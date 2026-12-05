const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { createNames, sepoliaProvider, sepoliaWallet, serviceContext } = require("../src/rounds/names");
const { createMirror } = require("../src/adapters/x402/hederaExact");
const { SELLER_LABEL } = require("../src/rounds/paidQuote");

const ROOT = path.join(__dirname, "..");
const ENS_FILE = path.join(ROOT, "deployments", "sepolia-ens.json");
const URL_DEFAULT = "http://127.0.0.1:4021/quote";
const PRICE_HBAR = 0.01;

async function main() {
  loadEnv();
  const dryRun = process.argv.includes("--dry-run");
  const ens = JSON.parse(fs.readFileSync(ENS_FILE, "utf8"));
  const account = (process.env.DATA_SELLER_ACCOUNT || process.env.HEDERA_TESTNET_ID || "").trim();
  if (!account) throw new Error("set DATA_SELLER_ACCOUNT (or HEDERA_TESTNET_ID) to the seller's Hedera account");
  const label = process.env.X402_SELLER_LABEL || SELLER_LABEL;
  const endpoint = process.env.DATA_SELLER_URL || URL_DEFAULT;
  const priceHbar = Number(process.env.DATA_PRICE_HBAR || PRICE_HBAR);
  const address = ethers.getAddress(await createMirror(getNetworkConfig("testnet").mirrorUrl).evmAddressOf(account));
  const wallet = dryRun && !process.env.SEPOLIA_OPERATOR_KEY ? sepoliaProvider() : sepoliaWallet();
  const names = createNames({ deployment: ens, wallet });
  const context = serviceContext({ label, text: "Sells the HBAR/USDT quote the basis agent forecasts from.", sells: "HBAR/USDT one-minute closes", priceHbar });
  const result = await names.ensureService({ label, address, context, endpoint }, { dryRun });
  const plan = [result.missing.length && `set ${result.missing.length} record(s)`, result.create && "create name"].filter(Boolean).join(", ");
  console.log(`${result.name} -> ${account} (${address}) at ${endpoint}, ${priceHbar} HBAR: ${plan ? `${dryRun ? "would " : ""}${plan}` : "up to date"}`);
  for (const tx of result.sent) console.log(`  ${tx.step} ${tx.hash}`);
}

main().catch((err) => {
  console.error(`ens-service failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
