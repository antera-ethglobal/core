const { ethers } = require("ethers");
const { normalizeEcdsaKey } = require("../config/env");

const DEFAULT_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const SEPOLIA_CHAIN_ID = 11155111;
const HEDERA_TESTNET_CHAIN_ID = 296;
const HEDERA_TESTNET_COIN_TYPE = 0x80000000 + HEDERA_TESTNET_CHAIN_ID;
const CONTEXT_KEY = "agent-context";
const PAYMENT_KEY = "payment-preference";
const WEB_ENDPOINT_KEY = "agent-endpoint[web]";
const X402_ENDPOINT_KEY = "agent-endpoint[x402]";
const HBAR_ON_HEDERA_TESTNET = "0x0001000002012800";
const NAME_VALID_SEC = 365 * 86_400;
const STATUS_CONFIRMATIONS = 2;
const RECORD_ROLES = (1n << 0n) | (1n << 4n) | (1n << 24n);
const REGISTRAR_ROLE = 1n << 0n;
const NAME_OWNER_ROLES = 0x1111100000000000000000000000000001111000n;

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
const RESOLVER_ABI = [
  "function resolve(bytes name, bytes data) view returns (bytes)",
  "function multicall(bytes[] calls) returns (bytes[])",
  "function setText(bytes name, string key, string value)",
  "function hasRootRoles(uint256 roleBitmap, address account) view returns (bool)",
  "function grantRootRoles(uint256 roleBitmap, address account) returns (bool)",
];
const REGISTRY_ABI = [
  "function findOwner(string label) view returns (address)",
  "function findTokenId(string label) view returns (uint256)",
  "function getResolver(string label) view returns (address)",
  "function register(string label, address owner, address registry, address resolver, uint256 roleBitmap, uint64 expiry) returns (uint256)",
  "function setResolver(uint256 anyId, address resolver)",
  "function hasRootRoles(uint256 roleBitmap, address account) view returns (bool)",
  "function grantRootRoles(uint256 roleBitmap, address account) returns (bool)",
];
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

function agentPage(siteUrl, label) {
  const site = (siteUrl || "").replace(/\/+$/, "");
  return site ? `${site}/fleet/?name=${label}` : undefined;
}

const statusOf = ({ joined, reputation }, pruneBelow) => (joined && reputation < pruneBelow ? "pruned" : "active");

function agentContext({ label, text, contractId, bondHbar, registry7930, agentId, status = "active", strategy, params, parent, generation, replaces }) {
  const lineage = Object.entries({ strategy, params, parent, generation, replaces }).filter(([, value]) => value !== undefined);
  return JSON.stringify({
    name: label,
    description: text,
    plays: `hedera:testnet:${contractId}`,
    bondHbar,
    registration: registrationKey(registry7930, agentId),
    status,
    ...Object.fromEntries(lineage),
  });
}

function serviceContext({ label, text, sells, priceHbar }) {
  return JSON.stringify({ name: label, kind: "service", description: text, sells, priceHbar, pay: "x402 exact, native HBAR on hedera:testnet", status: "active" });
}

function withStatus(context, status) {
  try {
    const parsed = JSON.parse(context);
    return parsed.status === status ? null : JSON.stringify({ ...parsed, status });
  } catch {
    return null;
  }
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

function sepoliaProvider(env = process.env) {
  return new ethers.JsonRpcProvider(rpcUrlOf(env), SEPOLIA_CHAIN_ID, { staticNetwork: true, batchMaxCount: 1 });
}

function sepoliaWallet(env = process.env) {
  const key = normalizeEcdsaKey(env.SEPOLIA_OPERATOR_KEY);
  if (!key) throw new Error("set SEPOLIA_OPERATOR_KEY in .env");
  return new ethers.Wallet(key, sepoliaProvider(env));
}

async function sendCall(wallet, call) {
  if (!ethers.isAddress(call.to) || !ethers.isHexString(call.data)) throw new Error("expected a call with `to` and `data`, as the ens CLI prints it");
  const tx = await wallet.sendTransaction({ to: call.to, data: call.data, value: BigInt(call.value || 0) });
  const receipt = await tx.wait();
  return { hash: tx.hash, block: receipt.blockNumber, gasUsed: receipt.gasUsed.toString(), from: wallet.address, to: receipt.to };
}

function createNames({ deployment, wallet }) {
  const resolverAddress = deployment.fleetResolver || deployment.resolver;
  const resolver = new ethers.Contract(resolverAddress, RESOLVER_ABI, wallet);
  const registry = new ethers.Contract(deployment.subregistry, REGISTRY_ABI, wallet);
  const suffix = `.${deployment.parent}`;
  const labelOf = (name) => (name.endsWith(suffix) ? name.slice(0, -suffix.length) : name);

  async function read(name, fn, args) {
    const out = await resolver.resolve(dnsName(name), RESOLVER.encodeFunctionData(fn, [ethers.namehash(name), ...args]));
    return RESOLVER.decodeFunctionResult(fn, out)[0];
  }

  const readText = (name, key) => read(name, "text", [key]);
  const readData = (name, key) => read(name, "data", [key]);
  const readAddress = async (name, coinType) => ethers.getAddress(ethers.hexlify(await read(name, "addr", [coinType])));
  const exists = async (name) => (await registry.findOwner(labelOf(name))) !== ethers.ZeroAddress;

  async function matches(name, record) {
    try {
      if (record.type === "text") return (await readText(name, record.key)) === record.value;
      if (record.type === "data") return ethers.hexlify(await readData(name, record.key)) === record.value.toLowerCase();
      return (await readAddress(name, record.coinType)) === ethers.getAddress(record.address);
    } catch {
      return false;
    }
  }

  function recordsFor(name, { address, agentId, context, consent, endpoint }) {
    return [
      { type: "address", coinType: HEDERA_TESTNET_COIN_TYPE, address },
      { type: "text", key: CONTEXT_KEY, value: context },
      { type: "text", key: registrationKey(deployment.agentRegistry7930, agentId), value: "1" },
      { type: "data", key: PAYMENT_KEY, value: HBAR_ON_HEDERA_TESTNET },
      ...(consent ? consentRecords(name, address, consent) : []),
      ...(endpoint ? [{ type: "text", key: WEB_ENDPOINT_KEY, value: endpoint }] : []),
    ];
  }

  async function mined(step, pending, confirmations = 1) {
    const tx = await pending;
    const receipt = await tx.wait(confirmations);
    return { step, hash: tx.hash, block: receipt.blockNumber };
  }

  async function setStatus(label, status, { dryRun = false } = {}) {
    const name = `${label}${suffix}`;
    const next = withStatus(await readText(name, CONTEXT_KEY), status);
    if (!next || dryRun) return { name, changed: Boolean(next) };
    return { name, changed: true, ...(await mined("status", resolver.setText(dnsName(name), CONTEXT_KEY, next), STATUS_CONFIRMATIONS)) };
  }

  async function ensureAgent({ label, address, agentId, context, consent, endpoint }, { dryRun = false } = {}) {
    const name = `${label}${suffix}`;
    const create = !(await exists(name));
    const repoint = !create && (await registry.getResolver(label)) !== resolverAddress;
    const missing = [];
    for (const record of recordsFor(name, { address, agentId, context, consent, endpoint })) {
      if (!(await matches(name, record))) missing.push(record);
    }
    const sent = [];
    if (!dryRun && missing.length) sent.push(await mined("records", resolver.multicall(missing.map((record) => setterFor(name, record)))));
    if (!dryRun && create) {
      const expiry = Math.floor(Date.now() / 1000) + NAME_VALID_SEC;
      sent.push(await mined("subname", registry.register(label, wallet.address, ethers.ZeroAddress, resolverAddress, NAME_OWNER_ROLES, expiry)));
    }
    if (!dryRun && repoint) sent.push(await mined("resolver", registry.setResolver(await registry.findTokenId(label), resolverAddress)));
    return { name, create, repoint, missing: missing.map((r) => r.key || `address:${r.coinType}`), sent };
  }

  async function ensureService({ label, address, context, endpoint }, { dryRun = false } = {}) {
    const name = `${label}${suffix}`;
    const create = !(await exists(name));
    const records = [
      { type: "address", coinType: HEDERA_TESTNET_COIN_TYPE, address },
      { type: "text", key: CONTEXT_KEY, value: context },
      { type: "data", key: PAYMENT_KEY, value: HBAR_ON_HEDERA_TESTNET },
      { type: "text", key: X402_ENDPOINT_KEY, value: endpoint },
    ];
    const missing = [];
    for (const record of records) {
      if (!(await matches(name, record))) missing.push(record);
    }
    const sent = [];
    if (!dryRun && missing.length) sent.push(await mined("records", resolver.multicall(missing.map((record) => setterFor(name, record)))));
    if (!dryRun && create) {
      const expiry = Math.floor(Date.now() / 1000) + NAME_VALID_SEC;
      sent.push(await mined("subname", registry.register(label, wallet.address, ethers.ZeroAddress, resolverAddress, NAME_OWNER_ROLES, expiry)));
    }
    return { name, create, missing: missing.map((r) => r.key || `address:${r.coinType}`), sent };
  }

  async function delegate(account, { dryRun = false } = {}) {
    if (resolverAddress === deployment.resolver) throw new Error("the agents share the parent's resolver; set fleetResolver in the deployment first");
    const grants = [
      { step: "records on the agents' resolver", contract: resolver, roles: RECORD_ROLES },
      { step: "subnames under the parent", contract: registry, roles: REGISTRAR_ROLE },
    ];
    const sent = [];
    for (const grant of grants) {
      if (await grant.contract.hasRootRoles(grant.roles, account)) continue;
      sent.push(dryRun ? { step: grant.step } : await mined(grant.step, grant.contract.grantRootRoles(grant.roles, account)));
    }
    return sent;
  }

  return { ensureAgent, ensureService, setStatus, delegate, exists, readText, readAddress, readData };
}

module.exports = {
  createNames,
  sepoliaProvider,
  sepoliaWallet,
  sendCall,
  registrationKey,
  agentContext,
  statusOf,
  withStatus,
  agentPage,
  signConsent,
  consentSigner,
  consentRecords,
  HEDERA_TESTNET_CHAIN_ID,
  HEDERA_TESTNET_COIN_TYPE,
  CONTEXT_KEY,
  PAYMENT_KEY,
  HBAR_ON_HEDERA_TESTNET,
  X402_ENDPOINT_KEY,
  serviceContext,
};
