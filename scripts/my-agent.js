const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { ROUNDS_ABI } = require("../src/rounds/abi");
const { createAgent } = require("../src/rounds/agent");
const { createPriceHistory } = require("../src/rounds/market");
const { trend } = require("../src/rounds/forecasters");

const TICK_MS = 15_000;
const NAME = process.env.AGENT_NAME || "my-agent";
const BOND_HBAR = Number(process.env.AGENT_BOND_HBAR || 1);

async function forecast({ prices }) {
  return trend({ prices });
}

async function main() {
  loadEnv();
  if (!process.env.AGENT_KEY) throw new Error("set AGENT_KEY to the hex ECDSA private key of a funded Hedera testnet account");
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "testnet-rounds.json"), "utf8"));
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const rounds = new ethers.Contract(deployment.roundsAddress, ROUNDS_ABI, provider);
  const prices = createPriceHistory(provider, net.priceOracle);
  const log = (who, msg) => console.log(`${new Date().toLocaleTimeString()} ${who} ${msg}`);
  const agent = createAgent({
    name: NAME,
    wallet: new ethers.Wallet(process.env.AGENT_KEY, provider),
    rounds,
    bondHbar: BOND_HBAR,
    forecast,
    weibarsPerUnit: net.weibarsPerUnit,
    log,
    publish: async () => {},
  });
  log(NAME, `playing ${deployment.roundsContractId} as ${agent.address}`);
  for (;;) {
    try {
      await agent.tick(await rounds.status(), Math.floor(Date.now() / 1000), { prices: await prices() });
    } catch (err) {
      log(NAME, `error: ${err.shortMessage || err.message}`);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

main();
