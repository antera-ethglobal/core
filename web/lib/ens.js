import { createPublicClient, decodeAbiParameters, decodeFunctionResult, encodeFunctionData, getAddress, http, namehash, parseAbi, recoverTypedDataAddress, toHex } from "viem";
import { packetToBytes } from "viem/ens";

const SEPOLIA_CHAIN_ID = 11155111;
const HEDERA_TESTNET_CHAIN_ID = 296;
const HEDERA_TESTNET_COIN_TYPE = BigInt(0x80000000 + HEDERA_TESTNET_CHAIN_ID);
const ZERO = "0x0000000000000000000000000000000000000000";
const LOG_SPAN = 40_000n;
const CACHE_MS = 60_000;
const RETRY_MS = 5_000;

export const ENS = {
  parent: process.env.NEXT_PUBLIC_ENS_PARENT || "antera.eth",
  rpcUrl: process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
  hederaRpcUrl: process.env.NEXT_PUBLIC_HEDERA_RPC_URL || "https://testnet.hashio.io/api",
  universalResolver: "0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe",
  ethRegistry: "0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4",
  firstBlock: 12277490n,
  agentRegistry: "0x8004A818BFB912233c491871b3d84c89A494BD9e",
  agentRegistry7930: "0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e",
  app: "https://sepolia.app.ens.domains",
};

const UNIVERSAL = parseAbi(["function resolve(bytes name, bytes data) view returns (bytes, address)"]);
const RECORDS = parseAbi([
  "function text(bytes32 node, string key) view returns (string)",
  "function addr(bytes32 node, uint256 coinType) view returns (bytes)",
  "function data(bytes32 node, string key) view returns (bytes)",
]);
const REGISTRY = parseAbi([
  "function getSubregistry(string label) view returns (address)",
  "function findOwner(string label) view returns (address)",
  "event LabelRegistered(uint256 indexed tokenId, bytes32 indexed labelHash, string label, address owner, uint64 expiry, address indexed sender)",
]);
const AGENT_REGISTRY = parseAbi(["function ownerOf(uint256 agentId) view returns (address)", "function tokenURI(uint256 agentId) view returns (string)"]);
const JSON_URI = "data:application/json;base64,";
const CONSENT_TYPES = {
  Consent: [
    { name: "node", type: "bytes32" },
    { name: "accountChainId", type: "uint256" },
    { name: "account", type: "address" },
    { name: "expiresAt", type: "uint256" },
  ],
};
const CONSENT_DOMAIN = { name: "ENS Name Owned Accounts", version: "1", chainId: SEPOLIA_CHAIN_ID };

const sepolia = createPublicClient({ transport: http(ENS.rpcUrl) });
const hedera = createPublicClient({ transport: http(ENS.hederaRpcUrl) });

export const ensLink = (name) => `${ENS.app}/${name}`;
export const isService = (entry) => entry.kind === "service";

async function record(name, functionName, args) {
  const call = encodeFunctionData({ abi: RECORDS, functionName, args: [namehash(name), ...args] });
  const [out] = await sepolia.readContract({ address: ENS.universalResolver, abi: UNIVERSAL, functionName: "resolve", args: [toHex(packetToBytes(name)), call] });
  return decodeFunctionResult({ abi: RECORDS, functionName, data: out });
}

export function parseContext(text) {
  try {
    const context = JSON.parse(text);
    return context && typeof context === "object" ? context : null;
  } catch {
    return null;
  }
}

const labelIn = (name) => (typeof name === "string" && name.endsWith(`.${ENS.parent}`) ? name.slice(0, -ENS.parent.length - 1) : null);

export function lineageOf(context) {
  const params = context?.params && typeof context.params === "object" ? Object.entries(context.params).filter(([, value]) => typeof value === "number") : [];
  return {
    strategy: typeof context?.strategy === "string" ? context.strategy : null,
    params: params.length ? Object.fromEntries(params) : null,
    generation: Number.isInteger(context?.generation) ? context.generation : null,
    parent: labelIn(context?.parent),
    replaces: labelIn(context?.replaces),
  };
}

export function parseRegistration(key) {
  const match = /^agent-registration\[(0x[0-9a-fA-F]+)\]\[([^[\]]+)\]$/.exec(key || "");
  return match ? { registry: match[1].toLowerCase(), agentId: match[2] } : null;
}

export function claimOf(uri, name) {
  if (!uri || !uri.startsWith(JSON_URI)) return null;
  try {
    const services = JSON.parse(atob(uri.slice(JSON_URI.length))).services || [];
    return services.some((service) => service.name === "ENS" && service.endpoint === name);
  } catch {
    return null;
  }
}

async function labelsUnder(subregistry) {
  const head = await sepolia.getBlockNumber();
  const labels = new Set();
  for (let from = ENS.firstBlock; from <= head; from += LOG_SPAN) {
    const to = from + LOG_SPAN - 1n < head ? from + LOG_SPAN - 1n : head;
    const logs = await sepolia.getLogs({ address: subregistry, event: REGISTRY[2], fromBlock: from, toBlock: to });
    for (const log of logs) labels.add(log.args.label);
  }
  const owners = await Promise.all([...labels].map((label) => sepolia.readContract({ address: subregistry, abi: REGISTRY, functionName: "findOwner", args: [label] })));
  return [...labels].filter((_, i) => owners[i] !== ZERO);
}

async function consentOf(name, address) {
  const [list, proof] = await Promise.all([
    record(name, "data", [`accounts[${HEDERA_TESTNET_CHAIN_ID}]`]),
    record(name, "data", [`accounts[${HEDERA_TESTNET_CHAIN_ID}][${address.toLowerCase()}]`]),
  ]);
  if (list === "0x" && proof === "0x") return null;
  try {
    const listed = list.toLowerCase().includes(address.slice(2).toLowerCase());
    const [expiresAt, signature] = decodeAbiParameters([{ type: "uint256" }, { type: "bytes" }], proof);
    const message = { node: namehash(name), accountChainId: BigInt(HEDERA_TESTNET_CHAIN_ID), account: address, expiresAt };
    const signer = await recoverTypedDataAddress({ domain: CONSENT_DOMAIN, types: CONSENT_TYPES, primaryType: "Consent", message, signature });
    return { ok: listed && signer === address && Number(expiresAt) > Date.now() / 1000, expiresAt: Number(expiresAt) };
  } catch {
    return { ok: false, expiresAt: null };
  }
}

async function readAgent(label) {
  const name = `${label}.${ENS.parent}`;
  const [contextText, addressBytes, payment, endpoint] = await Promise.all([
    record(name, "text", ["agent-context"]),
    record(name, "addr", [HEDERA_TESTNET_COIN_TYPE]),
    record(name, "data", ["payment-preference"]),
    record(name, "text", ["agent-endpoint[web]"]),
  ]);
  const context = parseContext(contextText);
  const address = addressBytes.length === 42 ? getAddress(addressBytes) : null;
  const registration = parseRegistration(context?.registration);
  const ours = registration?.registry === ENS.agentRegistry7930;
  const entry = (functionName) => hedera.readContract({ address: ENS.agentRegistry, abi: AGENT_REGISTRY, functionName, args: [BigInt(registration.agentId)] }).catch(() => null);
  const service = context?.kind === "service";
  const [link, owner, card, consent, payEndpoint] = await Promise.all([
    registration ? record(name, "text", [context.registration]) : "",
    ours ? entry("ownerOf") : null,
    ours ? entry("tokenURI") : null,
    address ? consentOf(name, address) : null,
    service ? record(name, "text", ["agent-endpoint[x402]"]) : "",
  ]);
  const checks = {
    linked: link !== "",
    owned: Boolean(owner && address && getAddress(owner) === address),
    consented: consent ? consent.ok : null,
    claimed: claimOf(card, name),
  };
  return {
    label,
    name,
    address,
    agentId: ours ? Number(registration.agentId) : null,
    description: context?.description || contextText,
    status: context?.status || null,
    plays: context?.plays || null,
    bondHbar: context?.bondHbar ?? null,
    registration: context?.registration || null,
    consentExpiresAt: consent?.expiresAt ?? null,
    endpoint: endpoint || null,
    paysInHbar: payment === "0x0001000002012800",
    kind: service ? "service" : "agent",
    sells: service ? context.sells || null : null,
    priceHbar: service ? context.priceHbar ?? null : null,
    payEndpoint: payEndpoint || null,
    ...lineageOf(context),
    checks,
    verified: checks.linked && checks.owned && checks.consented !== false,
  };
}

async function readFleet() {
  const label = ENS.parent.split(".")[0];
  const subregistry = await sepolia.readContract({ address: ENS.ethRegistry, abi: REGISTRY, functionName: "getSubregistry", args: [label] });
  if (subregistry === ZERO) return [];
  return Promise.all((await labelsUnder(subregistry)).map(readAgent));
}

let cached = { at: 0, fleet: [] };
let pending = null;

const readNow = () => readFleet().then((fleet) => ({ at: Date.now(), fleet }));
const keepLast = () => ({ at: Date.now() - CACHE_MS + RETRY_MS, fleet: cached.fleet });

export function fetchFleet() {
  if (Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.fleet);
  pending ||= readNow()
    .catch(readNow)
    .catch(keepLast)
    .then((next) => {
      cached = next;
      pending = null;
      return next.fleet;
    });
  return pending;
}

export const checkList = (agent) => [
  { ok: agent.checks.linked, text: agent.checks.linked ? "its ENS name carries the link to its registry entry" : "its ENS name has no link to a registry entry" },
  { ok: agent.checks.owned, text: agent.checks.owned ? "that registry entry is owned by the account on the name" : "the registry entry is not owned by the account on the name" },
  {
    ok: agent.checks.consented === true,
    text: agent.checks.consented === null ? "the account has not signed its consent yet" : agent.checks.consented ? "the account signed its consent to be listed" : "the consent signature does not check out",
  },
  { ok: agent.checks.claimed === true, text: agent.checks.claimed ? "its registry entry names this ENS name" : "its registry entry does not name this ENS name yet" },
];

export const explainChecks = (agent) => checkList(agent).map((check) => check.text).join("; ");
