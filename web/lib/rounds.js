import { createPublicClient, encodeAbiParameters, encodeFunctionData, http, keccak256, parseAbi } from "viem";

const TINY = 1e8;

export const ROUNDS = {
  address: process.env.NEXT_PUBLIC_ROUNDS_ADDRESS || "0x469C86bfBAF86987c6cc8172B6ecd0d7d42b6C84",
  contractId: process.env.NEXT_PUBLIC_ROUNDS_CONTRACT_ID || "0.0.11738569",
  topicId: process.env.NEXT_PUBLIC_ROUNDS_TOPIC_ID || "0.0.11724547",
  rpcUrl: process.env.NEXT_PUBLIC_HEDERA_RPC_URL || "https://testnet.hashio.io/api",
  mirrorUrl: process.env.NEXT_PUBLIC_MIRROR_NODE_URL || "https://testnet.mirrornode.hedera.com/api/v1",
  explorer: "https://hashscan.io/testnet",
  feed: "0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a",
  names: {
    "0x99fa24b8743f19727d0da62c86e314242cce61f6": "trend",
    "0xc7926560810538ac589cdba90d67f166aba473ba": "meanrev",
    "0x1804751aa1a3b645336d5ae290a8baa1fca9920e": "vol",
    "0xf28b572e213b96d34acde270e5f40b80a49a30f1": "echo",
    "0x4cdd8b98cd205cf241a2a87e5edefe690867cc6a": "llm",
  },
};

export const PHASES = ["Not started", "Open", "Decided", "Settled", "Voided"];

const ABI = parseAbi([
  "function status() view returns ((uint256 roundId, uint8 phase, uint64 commitEnd, uint64 revealEnd, uint64 settleAfter, uint256 entrants, uint256 principal, uint256 tokens, uint256 nav, uint256 totalShares, uint256 heldBonds, bool running, uint256 agentCount))",
  "function getRound(uint256) view returns ((uint8 phase, uint64 commitEnd, uint64 revealEnd, uint64 settleAfter, uint256 consensusBps, uint256 revealedBond, uint256 targetHbarBps, int256 traded, uint256 hbarBefore, uint256 tokensBefore, int256 entryPrice, uint256 entryUpdatedAt, int256 exitPrice, int256 pnl, bool up, address[] agents))",
  "function entryOf(uint256, address) view returns ((bytes32 commitHash, uint256 bond, uint256 probBps, bool revealed))",
  "function config() view returns (uint256 commitSec, uint256 revealSec, uint256 horizonSec, uint256 retrySec, uint256 maxWaitSec, uint256 minBond, uint256 thresholdBps, uint256 sizeCapBps, uint256 maxPosition, uint256 firstLossBps, uint256 carryBps, uint256 maxSlippageBps, uint256 learningBps, uint256 pruneBelow, uint256 gasFloor, uint256 decideGas, uint256 settleGas, uint256 minTrade)",
  "function agents(address) view returns (bool joined, uint256 reputation)",
  "function agentAddresses() view returns (address[])",
  "function pending(address) view returns (uint256)",
  "function shares(address) view returns (uint256)",
  "function worth(uint256) view returns (uint256)",
  "function spareBalance() view returns (uint256)",
  "function join()",
  "function commit(bytes32)",
  "function reveal(uint256, bytes32)",
  "function claim()",
  "function start()",
  "function deposit()",
  "function withdraw(uint256)",
]);

const FEED_ABI = parseAbi(["function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)"]);

const client = createPublicClient({ transport: http(ROUNDS.rpcUrl) });
const read = (functionName, args = []) => client.readContract({ address: ROUNDS.address, abi: ABI, functionName, args });

export const hbar = (tiny) => Number(tiny) / TINY;
export const nameOf = (addr) => ROUNDS.names[addr.toLowerCase()] || `${addr.slice(0, 6)}…${addr.slice(-4)}`;
export const link = (kind, id) => `${ROUNDS.explorer}/${kind}/${id}`;
export const encode = (functionName, args = []) => encodeFunctionData({ abi: ABI, functionName, args });

export function commitmentOf(roundId, agent, probBps, salt) {
  return keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "address" }, { type: "uint256" }, { type: "bytes32" }],
      [BigInt(roundId), agent, BigInt(probBps), salt],
    ),
  );
}

export function randomSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function readRound(id) {
  const r = await read("getRound", [BigInt(id)]);
  return {
    id,
    phase: Number(r.phase),
    consensus: Number(r.consensusBps) / 10_000,
    revealedBond: hbar(r.revealedBond),
    target: Number(r.targetHbarBps) / 10_000,
    traded: Number(r.traded) / TINY,
    entryPrice: Number(r.entryPrice) / 1e8,
    exitPrice: Number(r.exitPrice) / 1e8,
    pnl: Number(r.pnl) / 1e8,
    up: r.up,
    settleAfter: Number(r.settleAfter),
    agents: r.agents,
  };
}

async function readReasons() {
  try {
    const res = await fetch(`${ROUNDS.mirrorUrl}/topics/${ROUNDS.topicId}/messages?order=desc&limit=50`);
    const { messages = [] } = await res.json();
    const reasons = new Map();
    for (const m of messages) {
      try {
        const e = JSON.parse(atob(m.message));
        if (e.kind === "forecast" && e.address) reasons.set(`${e.round}:${e.address.toLowerCase()}`, { text: e.rationale, model: e.model, at: m.consensus_timestamp });
      } catch {}
    }
    return reasons;
  } catch {
    return new Map();
  }
}

async function readAgents(roundId, addresses) {
  return Promise.all(
    addresses.map(async (address) => {
      const [info, entry] = await Promise.all([read("agents", [address]), roundId ? read("entryOf", [BigInt(roundId), address]) : null]);
      return {
        address,
        name: nameOf(address),
        reputation: Number(info[1]) / 10_000,
        bond: entry ? hbar(entry.bond) : 0,
        sealed: Boolean(entry && entry.bond > 0n),
        revealed: Boolean(entry?.revealed),
        prob: entry?.revealed ? Number(entry.probBps) / 10_000 : null,
      };
    }),
  );
}

async function readMine(account, roundId) {
  if (!account) return null;
  const [info, entry, pending, shares] = await Promise.all([
    read("agents", [account]),
    roundId ? read("entryOf", [BigInt(roundId), account]) : null,
    read("pending", [account]),
    read("shares", [account]),
  ]);
  return {
    joined: info[0],
    reputation: Number(info[1]) / 10_000,
    sealed: Boolean(entry && entry.bond > 0n),
    revealed: Boolean(entry?.revealed),
    commitHash: entry?.commitHash || null,
    pending: hbar(pending),
    shares,
    worth: shares > 0n ? hbar(await read("worth", [shares])) : 0,
  };
}

export async function fetchRoundsState(account) {
  const [status, config, addresses, spare, feed] = await Promise.all([
    read("status"),
    read("config"),
    read("agentAddresses"),
    read("spareBalance"),
    client.readContract({ address: ROUNDS.feed, abi: FEED_ABI, functionName: "latestRoundData" }),
  ]);
  const roundId = Number(status.roundId);
  const ids = Array.from({ length: Math.min(roundId, 8) }, (_, i) => roundId - i);
  const [rounds, agents, mine, reasons] = await Promise.all([
    Promise.all(ids.map(readRound)),
    readAgents(roundId, addresses),
    readMine(account, roundId),
    readReasons(),
  ]);
  for (const a of agents) a.reason = reasons.get(`${roundId}:${a.address.toLowerCase()}`) || null;
  return {
    roundId,
    phase: Number(status.phase),
    commitEnd: Number(status.commitEnd),
    revealEnd: Number(status.revealEnd),
    settleAfter: Number(status.settleAfter),
    running: status.running,
    principal: hbar(status.principal),
    usdc: Number(status.tokens) / 1e6,
    nav: hbar(status.nav),
    heldBonds: hbar(status.heldBonds),
    totalShares: status.totalShares,
    spare: hbar(spare),
    price: Number(feed[1]) / 1e8,
    priceAt: Number(feed[3]),
    rules: {
      commitSec: Number(config[0]),
      revealSec: Number(config[1]),
      horizonSec: Number(config[2]),
      minBond: hbar(config[5]),
      threshold: Number(config[6]) / 10_000,
      maxPosition: hbar(config[8]),
      firstLoss: Number(config[9]) / 10_000,
      carry: Number(config[10]) / 10_000,
    },
    rounds,
    agents: agents.sort((a, b) => b.reputation - a.reputation),
    mine,
  };
}
