const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv, resolveOperator } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { reputationFor } = require("../src/rounds/identity");

loadEnv();

const ROOT = path.join(__dirname, "..");
const IDENTITIES = path.join(ROOT, "deployments", "testnet-identity.json");
const log = (who, msg) => console.log(`${who.padEnd(8)} ${msg}`);

async function outcomesOf(net, deployment) {
  const res = await fetch(`${net.mirrorUrl}/topics/${deployment.topicId}/messages?limit=100&order=asc`);
  const decoded = (await res.json()).messages.map((m) => {
    try {
      return { sequence: m.sequence_number, entry: JSON.parse(Buffer.from(m.message, "base64").toString("utf8")) };
    } catch {
      return null;
    }
  });
  return decoded.filter((m) => m && m.entry.kind === "outcome" && m.entry.contract === deployment.roundsContractId);
}

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  const identity = JSON.parse(fs.readFileSync(IDENTITIES, "utf8"));
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const wallet = new ethers.Wallet(resolveOperator("testnet").key, provider);
  const reputation = reputationFor({ net, deployment, wallet, agentIds: identity.agents, log });
  const from = identity.backfilledThrough || 0;
  let through = from;
  for (const { sequence, entry } of await outcomesOf(net, deployment)) {
    if (entry.round <= from) continue;
    await reputation.onOutcome(entry, { sequence });
    through = Math.max(through, entry.round);
  }
  fs.writeFileSync(IDENTITIES, `${JSON.stringify({ ...identity, backfilledThrough: through }, null, 2)}\n`);
  log("erc8004", `rated rounds ${from + 1}..${through}`);
}

main().catch((err) => {
  console.error(err.shortMessage || err.message);
  process.exit(1);
});
