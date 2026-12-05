const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { normalizeEcdsaKey } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { refreshCard } = require("../src/rounds/identity");
const { ROSTER, JUDGE } = require("../src/rounds/roster");

const ROOT = path.join(__dirname, "..");
const WEIBARS_PER_HBAR = 10n ** 18n;
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, name), "utf8"));
const log = (who, msg) => console.log(`${who.padEnd(8)} ${msg}`);
const hbar = (wei) => (Number((wei * 10_000n) / WEIBARS_PER_HBAR) / 10_000).toFixed(4);

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const net = getNetworkConfig("testnet");
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const accounts = readJson(process.argv.slice(2).find((arg) => !arg.startsWith("--")) || ".accounts.testnet.json");
  const identity = readJson("deployments/testnet-identity.json");
  const { gasPrice } = await provider.getFeeData();
  let total = 0n;

  for (const agent of [...ROSTER, JUDGE]) {
    const agentId = identity.agents[agent.name];
    const account = accounts[agent.account];
    if (agentId === undefined || !account) {
      log(agent.name, "skipped: it needs a registry id and its key");
      continue;
    }
    const wallet = new ethers.Wallet(normalizeEcdsaKey(account.key), provider);
    const result = await refreshCard(wallet, agentId, { dryRun });
    if (!result.changed) {
      log(agent.name, `registry entry #${agentId} is already complete`);
      continue;
    }
    const cost = result.gas * gasPrice;
    total += cost;
    log(agent.name, `registry entry #${agentId} ${dryRun ? "would be updated" : `updated ${result.hash}`}, about ${hbar(cost)} HBAR`);
  }
  log("total", `about ${hbar(total)} HBAR${dryRun ? ", nothing sent" : ""}`);
}

main().catch((err) => {
  console.error(`update-cards failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
