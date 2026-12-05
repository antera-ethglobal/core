const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { normalizeEcdsaKey } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { claimEnsName } = require("../src/rounds/identity");
const { ROSTER, JUDGE } = require("../src/rounds/roster");

const ROOT = path.join(__dirname, "..");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, name), "utf8"));
const log = (who, msg) => console.log(`${who.padEnd(8)} ${msg}`);

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const net = getNetworkConfig("testnet");
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const accounts = readJson(process.argv.slice(2).find((arg) => !arg.startsWith("--")) || ".accounts.testnet.json");
  const identity = readJson("deployments/testnet-identity.json");
  const ens = readJson("deployments/sepolia-ens.json");

  for (const agent of [...ROSTER, JUDGE]) {
    const agentId = identity.agents[agent.name];
    const named = ens.agents[agent.name];
    const account = accounts[agent.account];
    if (agentId === undefined || !named || !account) {
      log(agent.name, "skipped: it needs a registry id, an ENS name and its key");
      continue;
    }
    const wallet = new ethers.Wallet(normalizeEcdsaKey(account.key), provider);
    const result = await claimEnsName(wallet, agentId, named.name, { dryRun });
    const outcome = result.changed ? (dryRun ? `would name ${named.name}` : `now names ${named.name} ${result.hash}`) : `already names ${named.name}`;
    log(agent.name, `registry entry #${agentId} ${outcome}`);
  }
}

main().catch((err) => {
  console.error(`ens-claim failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
