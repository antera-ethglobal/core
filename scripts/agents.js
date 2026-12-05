const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { createHederaAuditBus } = require("../src/adapters/hedera/auditBus");
const forecasters = require("../src/rounds/forecasters");
const { createLlmForecaster } = require("../src/rounds/llmForecaster");
const { createPriceHistory } = require("../src/rounds/market");
const { createAgent, PHASE, GAS } = require("../src/rounds/agent");

loadEnv();

const ROOT = path.join(__dirname, "..");
const TICK_MS = 15_000;
const ROSTER = [
  { name: "trend", account: "quant", bondHbar: 2 },
  { name: "meanrev", account: "meanrev", bondHbar: 1.5 },
  { name: "vol", account: "wave", bondHbar: 1 },
  { name: "echo", account: "reckless", bondHbar: 1.2 },
  { name: "llm", account: "gen2", bondHbar: 2 },
];

const log = (who, msg) => console.log(`${new Date().toISOString().slice(11, 19)} ${who.padEnd(8)} ${msg}`);

function forecastFor(name, llm) {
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

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  const accounts = JSON.parse(fs.readFileSync(path.join(ROOT, ".accounts.testnet.json"), "utf8"));
  const abi = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json"), "utf8")).abi;
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const rounds = new ethers.Contract(deployment.roundsAddress, abi, provider);
  const history = createPriceHistory(provider, net.priceOracle);
  const llm = createLlmForecaster();
  const horizonMin = Math.round(Number(deployment.config.horizonSec) / 60);

  const agents = ROSTER.map((r) => {
    const acct = accounts[r.account];
    const bus = createHederaAuditBus({ networkConfig: net, operator: { id: acct.id, key: acct.key }, topicId: deployment.topicId });
    return createAgent({
      name: r.name,
      wallet: new ethers.Wallet(acct.key, provider),
      rounds,
      bondHbar: r.bondHbar,
      forecast: forecastFor(r.name, llm),
      weibarsPerUnit: net.weibarsPerUnit,
      log,
      publish: (entry) => bus.publish(entry).catch((err) => log(r.name, `hcs failed: ${err.message}`)),
    });
  });
  log("arena", `${agents.length} agents on ${deployment.roundsAddress}; llm ${llm.available ? llm.model : "off"}`);

  for (;;) {
    try {
      const status = await rounds.status();
      const now = Math.floor(Date.now() / 1000);
      const phase = Number(status.phase);
      if (!status.running && phase !== PHASE.Open && phase !== PHASE.Decided) {
        const starter = agents[0];
        log(starter.name, "loop is asleep, starting a round");
        await (await rounds.connect(new ethers.Wallet(accounts[ROSTER[0].account].key, provider)).start({ gasLimit: GAS.start })).wait();
        continue;
      }
      const prices = await history();
      const last = status.roundId > 1n ? await rounds.getRound(status.roundId - 1n) : null;
      const context = { prices, horizonMin, lastConsensusBps: last && Number(last.phase) === PHASE.Settled ? Number(last.consensusBps) : 0 };
      for (const agent of agents) {
        await agent.tick(status, now, context).catch((err) => log(agent.name, `error: ${err.shortMessage || err.message}`));
      }
    } catch (err) {
      log("arena", `error: ${err.shortMessage || err.message}`);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

main();
