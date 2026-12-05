const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { ROSTER, JUDGE } = require("../src/rounds/roster");
const { ROUNDS_ABI } = require("../src/rounds/abi");
const { createNames, sepoliaWallet, agentContext, statusOf } = require("../src/rounds/names");

const ROOT = path.join(__dirname, "..");
const ENS_FILE = path.join(ROOT, "deployments", "sepolia-ens.json");
const CONSENTS_FILE = path.join(ROOT, "deployments", "sepolia-ens-consents.json");
const OWNER_ABI = ["function ownerOf(uint256 agentId) view returns (address)"];

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const log = (who, msg) => console.log(`${who.padEnd(8)} ${msg}`);

async function main() {
  loadEnv();
  const dryRun = process.argv.includes("--dry-run");
  const ens = readJson(ENS_FILE);
  const consents = fs.existsSync(CONSENTS_FILE) ? readJson(CONSENTS_FILE) : {};
  const identity = readJson(path.join(ROOT, "deployments", "testnet-identity.json"));
  const rounds = readJson(path.join(ROOT, "deployments", "testnet-rounds.json"));
  const net = getNetworkConfig("testnet");
  const hedera = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const registry = new ethers.Contract(identity.identityRegistry, OWNER_ABI, hedera);
  const contract = new ethers.Contract(rounds.roundsAddress, ROUNDS_ABI, hedera);
  const pruneBelow = BigInt(rounds.config.pruneBelow);
  const site = (process.env.SITE_URL || "").replace(/\/+$/, "");
  const names = createNames({ deployment: ens, wallet: sepoliaWallet() });

  for (const agent of [...ROSTER, JUDGE]) {
    const agentId = identity.agents[agent.name];
    if (agentId === undefined) {
      log(agent.name, "no ERC-8004 id in deployments/testnet-identity.json, skipped");
      continue;
    }
    const address = await registry.ownerOf(agentId);
    const status = statusOf(await contract.agents(address), pruneBelow);
    const context = agentContext({ label: agent.name, text: agent.text, contractId: rounds.roundsContractId, bondHbar: agent.bondHbar, registry7930: ens.agentRegistry7930, agentId, status });
    const endpoint = site ? `${site}/fleet/?name=${agent.name}` : undefined;
    const result = await names.ensureAgent({ label: agent.name, address, agentId, context, consent: consents[agent.name], endpoint }, { dryRun });
    const plan = [result.missing.length && `set ${result.missing.length} record(s)`, result.create && "create name", result.repoint && "move to the agents' resolver"].filter(Boolean).join(", ");
    log(agent.name, `${result.name} -> ${address} #${agentId} ${status}: ${plan ? `${dryRun ? "would " : ""}${plan}` : "up to date"}`);
    for (const tx of result.sent) log(agent.name, `  ${tx.step} ${tx.hash}`);
    ens.agents[agent.name] = { name: result.name, agentId, address };
  }
  if (!dryRun) fs.writeFileSync(ENS_FILE, `${JSON.stringify(ens, null, 2)}\n`);
}

main().catch((err) => {
  console.error(`ens-fleet failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
