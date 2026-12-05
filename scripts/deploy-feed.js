const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");

loadEnv();

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "deployments", "testnet-feed.json");

async function contractIdOf(net, address) {
  for (let tries = 0; tries < 10; tries++) {
    const res = await fetch(`${net.mirrorUrl}/contracts/${address}`);
    if (res.ok) return (await res.json()).contract_id;
    await new Promise((r) => setTimeout(r, 3000));
  }
  return null;
}

async function main() {
  const net = getNetworkConfig("testnet");
  const deployment = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet-rounds.json"), "utf8"));
  const feed = await (await ethers.getContractFactory("ZoebiusFeed")).deploy(deployment.roundsAddress);
  await feed.waitForDeployment();
  const address = await feed.getAddress();
  const [id, answer, , updatedAt] = await feed.latestRoundData();
  fs.writeFileSync(OUT, `${JSON.stringify({ network: "testnet", deployedAt: new Date().toISOString(), feedAddress: address, feedContractId: await contractIdOf(net, address), roundsAddress: deployment.roundsAddress }, null, 2)}\n`);
  console.log(`feed ${address}: round ${id} P(up) ${Number(answer) / 1e4} decided ${new Date(Number(updatedAt) * 1000).toISOString()}`);
}

main().catch((err) => {
  console.error(err.shortMessage || err.message);
  process.exit(1);
});
