const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv } = require("../src/config/env");
const { createNames, sepoliaWallet } = require("../src/rounds/names");

const ENS_FILE = path.join(__dirname, "..", "deployments", "sepolia-ens.json");

async function main() {
  loadEnv();
  const account = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");
  if (!ethers.isAddress(account)) throw new Error("usage: node scripts/ens-delegate.js <address> [--dry-run]");
  const ens = JSON.parse(fs.readFileSync(ENS_FILE, "utf8"));
  const sent = await createNames({ deployment: ens, wallet: sepoliaWallet() }).delegate(account, { dryRun });
  if (sent.length === 0) console.log(`${account} already holds both rights`);
  for (const grant of sent) console.log(`${dryRun ? "would grant" : "granted"}: ${grant.step}${grant.hash ? ` ${grant.hash}` : ""}`);
  if (dryRun) return;
  ens.fleetManager = ethers.getAddress(account);
  fs.writeFileSync(ENS_FILE, `${JSON.stringify(ens, null, 2)}\n`);
}

main().catch((err) => {
  console.error(`ens-delegate failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
