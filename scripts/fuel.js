const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { getNetworkConfig } = require("../src/config/networks");
const { callStats, perRound, roundsAffordable } = require("../src/rounds/fuel");

const ROOT = path.join(__dirname, "..");
const ABI = path.join(ROOT, "artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json");
const PAGES = 10;
const BATCH = 5;

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (attempt >= 5) throw new Error(`mirror node ${res.status}`);
    await new Promise((r) => setTimeout(r, attempt * 1_000));
  }
}

async function resultsOf(mirrorUrl, contractId) {
  const rows = [];
  let next = `${mirrorUrl}/contracts/${contractId}/results?limit=100&order=desc&internal=true`;
  for (let page = 0; next && page < PAGES; page++) {
    const body = await getJson(next);
    rows.push(...body.results);
    next = body.links?.next && new URL(body.links.next, mirrorUrl).href;
  }
  return rows.filter((r) => !r.error_message);
}

async function withFees(mirrorUrl, rows, iface) {
  const calls = [];
  for (let i = 0; i < rows.length; i += BATCH) {
    calls.push(...(await Promise.all(rows.slice(i, i + BATCH).map(async (r) => {
      const { transactions } = await getJson(`${mirrorUrl}/transactions?timestamp=${r.timestamp}`);
      const name = iface.getFunction((r.function_parameters || "0x").slice(0, 10))?.name || "other";
      return { name, gas: r.gas_used, fee: transactions[0]?.charged_tx_fee || 0 };
    }))));
  }
  return calls;
}

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  const { abi } = JSON.parse(fs.readFileSync(ABI, "utf8"));
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const rounds = new ethers.Contract(deployment.roundsAddress, abi, provider);
  const rows = await resultsOf(net.mirrorUrl, deployment.roundsContractId);
  const stats = callStats(await withFees(net.mirrorUrl, rows, rounds.interface));
  const decided = stats.find((s) => s.name === "decide")?.calls;
  if (!decided) throw new Error("no decide call in the mirror node history");
  const cost = perRound(stats, decided);
  const [spare, config, status] = await Promise.all([rounds.spareBalance(), rounds.config(), rounds.status()]);
  const hbar = (v) => Number(v) / 1e8;
  console.log("call     count  meanGas   maxGas    meanHBAR");
  for (const s of stats) console.log(`${s.name.padEnd(8)} ${String(s.calls).padEnd(6)} ${String(s.meanGas).padEnd(9)} ${String(s.maxGas).padEnd(9)} ${s.meanHbar.toFixed(3)}`);
  console.log(`per round: contract ${cost.contract.toFixed(2)} HBAR, agents ${cost.agents.toFixed(2)} HBAR (${decided} decided rounds)`);
  console.log(`gas limits: decide ${config.decideGas}, settle ${config.settleGas}`);
  console.log(`contract spare ${hbar(spare).toFixed(2)} HBAR, start floor ${hbar(config.gasFloor).toFixed(2)} HBAR, running ${status.running}`);
  console.log(`rounds the contract fuel can start now: ${roundsAffordable(hbar(spare), hbar(config.gasFloor), cost.contract)}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
