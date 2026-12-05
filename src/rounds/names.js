const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ethers } = require("ethers");
const { normalizeEcdsaKey } = require("../config/env");

const ROOT = path.join(__dirname, "..", "..");
const WORK_DIR = path.join(ROOT, ".run", "ens-work");
const DEFAULT_CLI = path.join(ROOT, ".run", "ens-cli", "node_modules", "@ensdomains", "cli", "dist", "ens.mjs");
const DEFAULT_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const SEPOLIA_CHAIN_ID = 11155111;
const HEDERA_TESTNET_COIN_TYPE = 0x80000000 + 296;
const CONTEXT_KEY = "agent-context";
const READ_RETRIES = 6;
const READ_RETRY_MS = 4_000;

const RESOLVER = new ethers.Interface([
  "function text(bytes32 node, string key) view returns (string)",
  "function addr(bytes32 node, uint256 coinType) view returns (bytes)",
]);
const UNIVERSAL_ABI = ["function resolve(bytes name, bytes data) view returns (bytes, address)"];

const registrationKey = (registry7930, agentId) => `agent-registration[${registry7930}][${agentId}]`;
const rpcUrlOf = (env) => env.SEPOLIA_RPC_URL || DEFAULT_RPC;

function sepoliaWallet(env = process.env) {
  const key = normalizeEcdsaKey(env.SEPOLIA_OPERATOR_KEY);
  if (!key) throw new Error("set SEPOLIA_OPERATOR_KEY in .env");
  return new ethers.Wallet(key, new ethers.JsonRpcProvider(rpcUrlOf(env), SEPOLIA_CHAIN_ID, { staticNetwork: true, batchMaxCount: 1 }));
}

async function sendCall(wallet, call) {
  if (!ethers.isAddress(call.to) || !ethers.isHexString(call.data)) throw new Error("expected a call with `to` and `data`, as the ens CLI prints it");
  const tx = await wallet.sendTransaction({ to: call.to, data: call.data, value: BigInt(call.value || 0) });
  const receipt = await tx.wait();
  return { hash: tx.hash, block: receipt.blockNumber, gasUsed: receipt.gasUsed.toString(), from: wallet.address, to: receipt.to };
}

function createNames({ deployment, wallet, cliPath = process.env.ENS_CLI || DEFAULT_CLI, rpcUrl = rpcUrlOf(process.env) }) {
  const universal = new ethers.Contract(deployment.universalResolver, UNIVERSAL_ABI, wallet.provider);

  function cli(...args) {
    if (!fs.existsSync(cliPath)) throw new Error(`ENS CLI not found at ${cliPath}; install it as docs/ens.md says`);
    fs.mkdirSync(WORK_DIR, { recursive: true });
    try {
      return JSON.parse(
        execFileSync(process.execPath, [cliPath, ...args, "--chain", "sepolia", "--json"], {
          cwd: WORK_DIR,
          env: { HOME: WORK_DIR, NO_UPDATE_NOTIFIER: "1", CI: "1", ETH_RPC_URL: rpcUrl },
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
      );
    } catch (err) {
      const raw = String(err.stdout || err.stderr || err.message);
      const detail = raw.trim().startsWith("{") ? JSON.parse(raw).message || raw : raw;
      throw new Error(`ens ${args.slice(0, 2).join(" ")} failed: ${detail.split("\n")[0].slice(0, 300)}`);
    }
  }

  async function resolve(name, fn, args) {
    const call = RESOLVER.encodeFunctionData(fn, [ethers.namehash(name), ...args]);
    const [out] = await universal.resolve(ethers.dnsEncode(name, 255), call, { enableCcipRead: true });
    return RESOLVER.decodeFunctionResult(fn, out)[0];
  }

  const readText = (name, key) => resolve(name, "text", [key]);
  const readAddress = async (name, coinType) => ethers.getAddress(ethers.hexlify(await resolve(name, "addr", [coinType])));
  const exists = (name) => cli("whois", name).status === "REGISTERED";

  async function matches(name, record) {
    try {
      if (record.type === "text") return (await readText(name, record.key)) === record.value;
      return (await readAddress(name, record.coinType)) === ethers.getAddress(record.address);
    } catch {
      return false;
    }
  }

  async function afterWrite(build) {
    for (let attempt = 1; ; attempt++) {
      try {
        return build();
      } catch (err) {
        if (attempt === READ_RETRIES) throw err;
        await new Promise((r) => setTimeout(r, READ_RETRY_MS));
      }
    }
  }

  function recordsFor({ address, agentId, context }) {
    return [
      { type: "address", coinType: HEDERA_TESTNET_COIN_TYPE, address },
      { type: "text", key: CONTEXT_KEY, value: context },
      { type: "text", key: registrationKey(deployment.agentRegistry7930, agentId), value: "1" },
    ];
  }

  async function ensureAgent({ label, address, agentId, context }, { dryRun = false } = {}) {
    const name = `${label}.${deployment.parent}`;
    const create = !exists(name);
    const missing = [];
    for (const record of recordsFor({ address, agentId, context })) {
      if (create || !(await matches(name, record))) missing.push(record);
    }
    const sent = [];
    if (!dryRun && create) sent.push({ step: "subname", ...(await sendCall(wallet, cli("subname", "create", name, "--owner", wallet.address))) });
    if (!dryRun && missing.length) {
      const call = await afterWrite(() => cli("set", "batch", name, "--data", JSON.stringify(missing)));
      sent.push({ step: "records", ...(await sendCall(wallet, call)) });
    }
    return { name, create, missing: missing.map((r) => r.key || `address:${r.coinType}`), sent };
  }

  return { ensureAgent, exists, readText, readAddress };
}

module.exports = { createNames, sepoliaWallet, sendCall, registrationKey, HEDERA_TESTNET_COIN_TYPE, CONTEXT_KEY };
