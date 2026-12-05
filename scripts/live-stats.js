const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { getNetworkConfig } = require("../src/config/networks");
const { tally, stretches, senders } = require("../src/rounds/liveStats");

const ROOT = path.join(__dirname, "..");
const ABI = path.join(ROOT, "artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json");
const PAGES = 60;
const BATCH = 4;
const STEPS = ["start", "decide", "settle"];

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (attempt >= 5) throw new Error(`mirror node ${res.status}`);
    await new Promise((r) => setTimeout(r, attempt * 1_000));
  }
}

async function resultsOf(mirrorUrl, contractId, internal) {
  const rows = [];
  let next = `${mirrorUrl}/contracts/${contractId}/results?limit=100&order=asc${internal ? "&internal=true" : ""}`;
  for (let page = 0; next && page < PAGES; page++) {
    const body = await getJson(next);
    rows.push(...body.results);
    next = body.links?.next && new URL(body.links.next, mirrorUrl).href;
  }
  return rows.filter((row) => !row.error_message);
}

async function roundsOf(contract, last) {
  const rounds = [];
  for (let id = 1; id <= last; id += BATCH) {
    const ids = Array.from({ length: Math.min(BATCH, last - id + 1) }, (_, i) => id + i);
    const rows = await Promise.all(ids.map((roundId) => contract.getRound(roundId)));
    rows.forEach((row, i) => rounds.push({ id: ids[i], phase: Number(row.phase), traded: row.traded, commitEnd: Number(row.commitEnd) }));
  }
  return rounds;
}

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  const { abi } = JSON.parse(fs.readFileSync(ABI, "utf8"));
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const contract = new ethers.Contract(deployment.roundsAddress, abi, provider);
  const nameOf = (row) => contract.interface.getFunction((row.function_parameters || "0x").slice(0, 10))?.name || "other";
  const [status, topLevel, all] = await Promise.all([
    contract.status(),
    resultsOf(net.mirrorUrl, deployment.roundsContractId, false),
    resultsOf(net.mirrorUrl, deployment.roundsContractId, true),
  ]);
  const rounds = await roundsOf(contract, Number(status.roundId));
  const direct = new Set(topLevel.map((row) => row.timestamp));
  const calls = all.map((row) => ({ name: nameOf(row), topLevel: direct.has(row.timestamp), at: Number(row.timestamp) }));
  const totals = tally(rounds);
  const sent = senders(calls, STEPS);
  const wakes = calls.filter((call) => call.name === "start").map((call) => call.at);
  const runs = stretches(rounds, wakes, Number(deployment.config.commitSec));
  const longest = runs.reduce((best, run) => (run.settled > best.settled ? run : best), runs[0]);
  const current = runs[runs.length - 1];
  const day = (sec) => new Date(sec * 1000).toISOString().slice(0, 16).replace("T", " ");
  console.log(`contract ${deployment.roundsContractId}, read ${day(Number(all[all.length - 1].timestamp))} UTC by its last call`);
  console.log(`rounds: ${totals.opened} opened, ${totals.settled} settled, ${totals.voided} voided, ${totals.open} open`);
  console.log(`real swaps: ${totals.swapped.length} of the ${totals.settled} settled rounds (${totals.swapped.join(", ")})`);
  for (const step of STEPS) console.log(`${step.padEnd(6)} ran ${sent[step].scheduled} times as a call Hedera scheduled, ${sent[step].byAccount} times sent by an account`);
  console.log(`unbroken stretch now: rounds ${current.from}-${current.to}, ${current.settled} settled`);
  console.log(`longest stretch: rounds ${longest.from}-${longest.to}, ${longest.settled} settled`);
}

main().catch((err) => {
  console.error(`live-stats failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
