const fs = require("node:fs");
const { ethers } = require("ethers");
const { loadEnv, normalizeEcdsaKey } = require("../src/config/env");

const SEPOLIA_CHAIN_ID = 11155111;
const DEFAULT_RPC = "https://ethereum-sepolia-rpc.publicnode.com";

function readCall(source) {
  const call = JSON.parse(fs.readFileSync(source && source !== "-" ? source : 0, "utf8"));
  if (!ethers.isAddress(call.to) || !ethers.isHexString(call.data)) throw new Error("expected JSON with `to` and `data`, as the ens CLI prints it");
  return { to: call.to, data: call.data, value: BigInt(call.value || 0) };
}

async function main() {
  loadEnv();
  const key = normalizeEcdsaKey(process.env.SEPOLIA_OPERATOR_KEY);
  if (!key) throw new Error("set SEPOLIA_OPERATOR_KEY in .env");
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL || DEFAULT_RPC, SEPOLIA_CHAIN_ID, { staticNetwork: true, batchMaxCount: 1 });
  const wallet = new ethers.Wallet(key, provider);
  const tx = await wallet.sendTransaction(readCall(process.argv[2]));
  const receipt = await tx.wait();
  console.log(JSON.stringify({ hash: tx.hash, block: receipt.blockNumber, gasUsed: receipt.gasUsed.toString(), from: wallet.address, to: receipt.to }));
}

main().catch((err) => {
  console.error(`ens-send failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
