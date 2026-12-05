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
const HEDERA_TESTNET_CHAIN_ID = 296;
const HEDERA_TESTNET_COIN_TYPE = 0x80000000 + HEDERA_TESTNET_CHAIN_ID;
const CONTEXT_KEY = "agent-context";
const PAYMENT_KEY = "payment-preference";
const HBAR_ON_HEDERA_TESTNET = "0x0001000002012800";

const RESOLVER = new ethers.Interface([
  "function text(bytes32 node, string key) view returns (string)",
  "function addr(bytes32 node, uint256 coinType) view returns (bytes)",
  "function data(bytes32 node, string key) view returns (bytes)",
]);
const SETTERS = new ethers.Interface([
  "function setText(bytes name, string key, string value)",
  "function setAddress(bytes name, uint256 coinType, bytes addressBytes)",
  "function setData(bytes name, string key, bytes value)",
  "function multicall(bytes[] calls) returns (bytes[])",
]);
const UNIVERSAL_ABI = ["function resolve(bytes name, bytes data) view returns (bytes, address)"];
const CONSENT_DOMAIN = { name: "ENS Name Owned Accounts", version: "1", chainId: SEPOLIA_CHAIN_ID };
const CONSENT_TYPES = {
  Consent: [
    { name: "node", type: "bytes32" },
    { name: "accountChainId", type: "uint256" },
    { name: "account", type: "address" },
    { name: "expiresAt", type: "uint256" },
  ],
};

const registrationKey = (registry7930, agentId) => `agent-registration[${registry7930}][${agentId}]`;
const dnsName = (name) => ethers.dnsEncode(name, 255);

function agentContext({ label, text, contractId, bondHbar, registry7930, agentId, status = "active" }) {
  return JSON.stringify({
    name: label,
    description: text,
    plays: `hedera:testnet:${contractId}`,
    bondHbar,
    registration: registrationKey(registry7930, agentId),
    status,
  });
}

function setterFor(name, record) {
  if (record.type === "text") return SETTERS.encodeFunctionData("setText", [dnsName(name), record.key, record.value]);
  if (record.type === "data") return SETTERS.encodeFunctionData("setData", [dnsName(name), record.key, record.value]);
  return SETTERS.encodeFunctionData("setAddress", [dnsName(name), record.coinType, record.address]);
}
const rpcUrlOf = (env) => env.SEPOLIA_RPC_URL || DEFAULT_RPC;
const consentMessage = (name, account, expiresAt) => ({ node: ethers.namehash(name), accountChainId: HEDERA_TESTNET_CHAIN_ID, account, expiresAt });

async function signConsent(agentWallet, name, expiresAt) {
  const signature = await agentWallet.signTypedData(CONSENT_DOMAIN, CONSENT_TYPES, consentMessage(name, agentWallet.address, expiresAt));
  return { name, account: agentWallet.address, expiresAt, signature };
}

function consentSigner(consent) {
  return ethers.verifyTypedData(CONSENT_DOMAIN, CONSENT_TYPES, consentMessage(consent.name, consent.account, consent.expiresAt), consent.signature);
}

function consentRecords(name, address, consent, now = Math.floor(Date.now() / 1000)) {
  const account = ethers.getAddress(address);
  if (consent.name !== name || consentSigner(consent) !== account) throw new Error(`the consent for ${name} is not signed by ${account}`);
  if (consent.expiresAt <= now) throw new Error(`the consent for ${name} has expired`);
  const coder = ethers.AbiCoder.defaultAbiCoder();
  return [
    { type: "data", key: `accounts[${HEDERA_TESTNET_CHAIN_ID}]`, value: coder.encode(["address"], [account]) },
    { type: "data", key: `accounts[${HEDERA_TESTNET_CHAIN_ID}][${account.toLowerCase()}]`, value: coder.encode(["uint256", "bytes"], [consent.expiresAt, consent.signature]) },
  ];
}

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
    const [out] = await universal.resolve(dnsName(name), call, { enableCcipRead: true });
    return RESOLVER.decodeFunctionResult(fn, out)[0];
  }

  const readText = (name, key) => resolve(name, "text", [key]);
  const readData = (name, key) => resolve(name, "data", [key]);
  const readAddress = async (name, coinType) => ethers.getAddress(ethers.hexlify(await resolve(name, "addr", [coinType])));
  const exists = (name) => cli("whois", name).status === "REGISTERED";

  async function matches(name, record) {
    try {
      if (record.type === "text") return (await readText(name, record.key)) === record.value;
      if (record.type === "data") return ethers.hexlify(await readData(name, record.key)) === record.value.toLowerCase();
      return (await readAddress(name, record.coinType)) === ethers.getAddress(record.address);
    } catch {
      return false;
    }
  }

  function recordsFor(name, { address, agentId, context, consent }) {
    return [
      { type: "address", coinType: HEDERA_TESTNET_COIN_TYPE, address },
      { type: "text", key: CONTEXT_KEY, value: context },
      { type: "text", key: registrationKey(deployment.agentRegistry7930, agentId), value: "1" },
      { type: "data", key: PAYMENT_KEY, value: HBAR_ON_HEDERA_TESTNET },
      ...(consent ? consentRecords(name, address, consent) : []),
    ];
  }

  async function ensureAgent({ label, address, agentId, context, consent }, { dryRun = false } = {}) {
    const name = `${label}.${deployment.parent}`;
    const create = !exists(name);
    const missing = [];
    for (const record of recordsFor(name, { address, agentId, context, consent })) {
      if (create || !(await matches(name, record))) missing.push(record);
    }
    const sent = [];
    if (!dryRun && create) {
      const call = cli("subname", "create", name, "--owner", wallet.address, "--resolver", deployment.resolver);
      sent.push({ step: "subname", ...(await sendCall(wallet, call)) });
    }
    if (!dryRun && missing.length) {
      const data = SETTERS.encodeFunctionData("multicall", [missing.map((record) => setterFor(name, record))]);
      sent.push({ step: "records", ...(await sendCall(wallet, { to: deployment.resolver, data })) });
    }
    return { name, create, missing: missing.map((r) => r.key || `address:${r.coinType}`), sent };
  }

  return { ensureAgent, exists, readText, readAddress, readData };
}

module.exports = {
  createNames,
  sepoliaWallet,
  sendCall,
  registrationKey,
  agentContext,
  signConsent,
  consentSigner,
  consentRecords,
  HEDERA_TESTNET_CHAIN_ID,
  HEDERA_TESTNET_COIN_TYPE,
  CONTEXT_KEY,
  PAYMENT_KEY,
  HBAR_ON_HEDERA_TESTNET,
};
