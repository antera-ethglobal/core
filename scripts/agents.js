const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv, resolveOperator } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { createHederaAuditBus } = require("../src/adapters/hedera/auditBus");
const baseForecasters = require("../src/rounds/forecasters");
const { basis } = require("../src/rounds/basis");
const { paidForecaster, paidQuoteFromEnv } = require("../src/rounds/paidQuote");
const { createLlmClient } = require("../src/rounds/llmClient");
const { createLlmForecaster } = require("../src/rounds/llmForecaster");
const { createAggregator } = require("../src/rounds/aggregator");
const { createPrintHistory, marketAt } = require("../src/rounds/market");
const { createAgent, PHASE } = require("../src/rounds/agent");
const { createRecorder } = require("../src/rounds/recorder");
const { createKeeper } = require("../src/rounds/keeper");
const { reputationFor } = require("../src/rounds/identity");
const { ROSTER, JUDGE } = require("../src/rounds/roster");
const { fleetNames, regrownSeats, FORECASTER_SEATS } = require("../src/rounds/fleetRoster");
const { fleetStatus } = require("../src/rounds/fleetStatus");
const { autoRegrow, regrowFor } = require("../src/rounds/regrow");

loadEnv();

const forecasters = { ...baseForecasters, basis };

const ROOT = path.join(__dirname, "..");
const TICK_MS = 15_000;
const IDENTITIES = path.join(ROOT, "deployments", "testnet-identity.json");
const ENS_FILE = path.join(ROOT, "deployments", "sepolia-ens.json");

const log = (who, msg) => console.log(`${new Date().toISOString().slice(11, 19)} ${who.padEnd(8)} ${msg}`);

const paidData = paidQuoteFromEnv({ root: ROOT, log });

function forecastFor(name, llm) {
  if (name === "basis" && paidData) return paidForecaster(forecasters.basis, paidData);
  if (name !== "llm") return async (ctx) => forecasters[name](ctx);
  let warned = false;
  return async (ctx) => {
    if (!llm.available) {
      if (!warned) log("llm", "sitting out: no LLM key in .env");
      warned = true;
      return null;
    }
    try {
      return await llm.forecast(ctx);
    } catch (err) {
      return log("llm", `sitting out: ${err.message}`), null;
    }
  };
}

function reputationOf(net, deployment, operator, provider) {
  if (!fs.existsSync(IDENTITIES)) return { onOutcome: async () => {} };
  const agentIds = JSON.parse(fs.readFileSync(IDENTITIES, "utf8")).agents;
  return reputationFor({ net, deployment, wallet: new ethers.Wallet(operator.key, provider), agentIds, log });
}

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  if (!deployment.topicId) throw new Error("no topicId in deployments/testnet-rounds.json: run node scripts/create-topic.js");
  const accounts = JSON.parse(fs.readFileSync(path.join(ROOT, ".accounts.testnet.json"), "utf8"));
  const abi = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json"), "utf8")).abi;
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const rounds = new ethers.Contract(deployment.roundsAddress, abi, provider);
  const history = createPrintHistory(provider, net.priceOracle);
  const client = createLlmClient();
  const llm = createLlmForecaster(client);
  const horizonMin = Math.round(Number(deployment.config.horizonSec) / 60);

  const busFor = (acct) => createHederaAuditBus({ networkConfig: net, operator: { id: acct.id, key: acct.key }, topicId: deployment.topicId });
  const publisher = (name, bus) => (entry) => {
    const record = { ...entry, contract: deployment.roundsContractId };
    return bus.publish(record)
      .catch(() => busFor(resolveOperator("testnet")).publish(record))
      .catch((err) => log(name, `hcs failed: ${err.message}`));
  };
  const names = new Map(Object.entries(accounts).map(([role, acct]) => [new ethers.Wallet(acct.key).address.toLowerCase(), ROSTER.find((r) => r.account === role)?.name || role]));
  const nameOf = (address) => names.get(address.toLowerCase()) || `external-${address.slice(2, 8).toLowerCase()}`;

  const addressOf = (member) => (accounts[member.account] ? new ethers.Wallet(accounts[member.account].key).address : null);
  const fleet = [...ROSTER, JUDGE];
  const taken = fleet.map((member) => member.account);
  const spare = Object.keys(accounts).filter((role) => !taken.includes(role)).map((name) => ({ name }));
  const pruneBelow = BigInt(deployment.config.pruneBelow);
  const ensStatus = fleetStatus({ file: ENS_FILE, rounds, pruneBelow, roster: [...fleet, ...spare], log });
  await ensStatus.sync();
  const named = await fleetNames({ file: ENS_FILE, roster: fleet, addressOf, log });
  const inFleet = (member) => named === null || named.has(member.name);
  const seated = ROSTER.filter((r) => {
    if (accounts[r.account]) return inFleet(r);
    log(r.name, `sitting out: no "${r.account}" account in .accounts.testnet.json`);
    return false;
  });
  const agents = seated.map((r) => {
    const acct = accounts[r.account];
    const bus = busFor(acct);
    return createAgent({
      name: r.name,
      wallet: new ethers.Wallet(acct.key, provider),
      rounds,
      bondHbar: r.bondHbar,
      forecast: forecastFor(r.name, llm),
      weibarsPerUnit: net.weibarsPerUnit,
      log,
      publish: publisher(r.name, bus),
      pruneBelow,
    });
  });
  for (const seat of await regrownSeats({ file: ENS_FILE, accounts, taken, room: FORECASTER_SEATS - agents.length, log })) {
    const acct = accounts[seat.account];
    agents.push(createAgent({
      name: seat.name,
      wallet: new ethers.Wallet(acct.key, provider),
      rounds,
      bondHbar: seat.bondHbar,
      forecast: async (ctx) => seat.forecast(ctx),
      weibarsPerUnit: net.weibarsPerUnit,
      log,
      publish: publisher(seat.name, busFor(acct)),
      pruneBelow,
    }));
  }
  const judgeAcct = accounts[JUDGE.account];
  if (judgeAcct && inFleet(JUDGE)) {
    agents.push(createAggregator({
      name: JUDGE.name,
      wallet: new ethers.Wallet(judgeAcct.key, provider),
      rounds,
      bondHbar: JUDGE.bondHbar,
      weibarsPerUnit: net.weibarsPerUnit,
      llm: client,
      nameOf,
      maxShiftPct: Number(deployment.maxShiftBps || 1500) / 100,
      log,
      publish: publisher(JUDGE.name, busFor(judgeAcct)),
    }));
  }
  const operator = resolveOperator("testnet");
  const arenaBus = busFor(operator);
  const stamped = (entry) => ({ ...entry, contract: deployment.roundsContractId });
  const reputation = reputationOf(net, deployment, operator, provider);
  const regrowing = autoRegrow({ build: () => regrowFor({ root: ROOT, net, operator, provider, rounds, deployment, roster: fleet, log }), log });
  const recorder = createRecorder({
    rounds,
    nameOf,
    publish: (entry) => arenaBus.publish(stamped(entry)),
    onOutcome: (entry, receipt) => {
      ensStatus.sync().then(regrowing.afterOutcome);
      return reputation.onOutcome(stamped(entry), receipt);
    },
    readRecent: (limit) => arenaBus.readMessages(limit, "desc"),
    contractId: deployment.roundsContractId,
    log,
  });
  const keeper = createKeeper({ rounds, wallet: new ethers.Wallet(accounts[ROSTER[0].account].key, provider), log });
  log("arena", `${agents.length} agents on ${deployment.roundsAddress}; llm ${llm.available ? llm.model : "off"}; judge ${judgeAcct && client.available ? "on" : "off"}`);

  for (;;) {
    try {
      const status = await rounds.status();
      const now = Math.floor(Date.now() / 1000);
      if (await keeper.tick(status, now)) continue;
      const prints = await history();
      const prices = prints.map((p) => p.price);
      const market = await marketAt(prints, now).catch((err) => log("market", err.message) ?? null);
      const last = status.roundId > 1n ? await rounds.getRound(status.roundId - 1n) : null;
      const context = { prices, prints, now, roundId: Number(status.roundId), market, horizonMin, lastConsensusBps: last && Number(last.phase) === PHASE.Settled ? Number(last.consensusBps) : 0 };
      await recorder.tick(status).catch((err) => log("arena", `hcs record failed: ${err.shortMessage || err.message}`));
      for (const agent of agents) {
        await agent.tick(status, Math.floor(Date.now() / 1000), context).catch((err) => log(agent.name, `error: ${err.shortMessage || err.message}`));
      }
    } catch (err) {
      log("arena", `error: ${err.shortMessage || err.message}`);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

main();
