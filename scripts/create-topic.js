const fs = require("node:fs");
const path = require("node:path");
const { loadEnv, resolveOperator } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { createGuardedTopic } = require("../src/adapters/hedera/auditBus");

const ROOT = path.join(__dirname, "..");
const DEPLOYMENT = path.join(ROOT, "deployments", "testnet-rounds.json");
const ACCOUNTS = path.join(ROOT, ".accounts.testnet.json");

async function main() {
  loadEnv();
  const net = getNetworkConfig("testnet");
  const operator = resolveOperator("testnet");
  if (!operator) throw new Error("HEDERA_TESTNET_ID and HEDERA_TESTNET_KEY are required");
  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS, "utf8"));
  const deployment = JSON.parse(fs.readFileSync(DEPLOYMENT, "utf8"));
  const writers = [operator.key, ...Object.values(accounts).map((a) => a.key)];
  const topicId = await createGuardedTopic(net, operator, `zoebius rounds ${deployment.roundsContractId}`, writers);
  fs.writeFileSync(DEPLOYMENT, `${JSON.stringify({ ...deployment, topicId }, null, 2)}\n`);
  console.log(`Topic ${topicId}: only the operator and ${writers.length - 1} agent keys can write`);
  console.log(`${net.explorerUrl}/topic/${topicId}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
