const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { IDENTITY_REGISTRY, REPUTATION_REGISTRY, cardOf, registerAgent } = require("../src/rounds/identity");
const { ROSTER, JUDGE } = require("../src/rounds/roster");

loadEnv();

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "deployments", "testnet-identity.json");
const ENS_FILE = path.join(ROOT, "deployments", "sepolia-ens.json");

function linksOf(net, deployment) {
  return [
    { name: "rounds-contract", endpoint: `${net.explorerUrl}/contract/${deployment.roundsContractId}` },
    { name: "decision-log", endpoint: `${net.explorerUrl}/topic/${deployment.topicId}` },
  ];
}

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  const accounts = JSON.parse(fs.readFileSync(path.join(ROOT, ".accounts.testnet.json"), "utf8"));
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const saved = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { agents: {} };
  const parent = fs.existsSync(ENS_FILE) ? JSON.parse(fs.readFileSync(ENS_FILE, "utf8")).parent : null;
  for (const member of [...ROSTER, JUDGE]) {
    if (saved.agents[member.name] !== undefined) continue;
    const wallet = new ethers.Wallet(accounts[member.account].key, provider);
    const ensName = parent ? `${member.name}.${parent}` : undefined;
    const card = cardOf({ name: member.name, text: member.text, address: wallet.address, links: linksOf(net, deployment), ensName });
    saved.agents[member.name] = await registerAgent(wallet, card);
    console.log(`${member.name} -> ERC-8004 agent #${saved.agents[member.name]}`);
    fs.writeFileSync(OUT, `${JSON.stringify({ ...saved, identityRegistry: IDENTITY_REGISTRY, reputationRegistry: REPUTATION_REGISTRY }, null, 2)}\n`);
  }
}

main().catch((err) => {
  console.error(err.shortMessage || err.message);
  process.exit(1);
});
