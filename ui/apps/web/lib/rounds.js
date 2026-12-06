import { brier } from "./rules";
import { fetchFleet } from "./ens";
import { syncClock } from "./clock";
import { createPublicClient, encodeAbiParameters, encodeFunctionData, http, keccak256, parseAbi } from "viem";

const TINY = 1e8;
const ZERO = "0x0000000000000000000000000000000000000000";

export const ROUNDS = {
  address: process.env.NEXT_PUBLIC_ROUNDS_ADDRESS || "0xfA7Eb751E98Bd0b7344Ef540e703D687CBB505fF",
  contractId: process.env.NEXT_PUBLIC_ROUNDS_CONTRACT_ID || "0.0.11739184",
  topicId: process.env.NEXT_PUBLIC_ROUNDS_TOPIC_ID || "0.0.11745882",
  rpcUrl: process.env.NEXT_PUBLIC_HEDERA_RPC_URL || "https://testnet.hashio.io/api",
  mirrorUrl: process.env.NEXT_PUBLIC_MIRROR_NODE_URL || "https://testnet.mirrornode.hedera.com/api/v1",
  explorer: "https://hashscan.io/testnet",
  feed: "0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a",
  decisionFeedId: "0.0.11748695",
  identityRegistryId: "0.0.7919997",
  reputationRegistryId: "0.0.7919998",
};

export const PHASES = ["Not started", "Open", "Decided", "Settled", "Voided"];

const ABI = parseAbi([
  "function status() view returns ((uint256 roundId, uint8 phase, uint64 commitEnd, uint64 revealEnd, uint64 settleAfter, uint256 entrants, uint256 principal, uint256 tokens, uint256 nav, uint256 totalShares, uint256 heldBonds, bool running, uint256 agentCount))",
  "function getRound(uint256) view returns ((uint8 phase, uint64 commitEnd, uint64 revealEnd, uint64 settleAfter, uint256 consensusBps, uint256 revealedBond, uint256 targetHbarBps, int256 traded, uint256 hbarBefore, uint256 tokensBefore, int256 entryPrice, uint256 entryUpdatedAt, int256 exitPrice, int256 pnl, bool up, address[] agents))",
  "function entryOf(uint256, address) view returns ((bytes32 commitHash, uint256 bond, uint256 probBps, bool revealed))",
  "function config() view returns (uint256 commitSec, uint256 revealSec, uint256 horizonSec, uint256 retrySec, uint256 maxWaitSec, uint256 minBond, uint256 thresholdBps, uint256 sizeCapBps, uint256 maxPosition, uint256 firstLossBps, uint256 carryBps, uint256 maxSlippageBps, uint256 learningBps, uint256 pruneBelow, uint256 gasFloor, uint256 decideGas, uint256 settleGas, uint256 minTrade)",
  "function agents(address) view returns (bool joined, uint256 reputation)",
  "function blendOf(uint256) view returns ((address agent, uint256 crowdBps, uint256 aggregatorBps, uint256 finalBps))",
  "function blendSec() view returns (uint256)",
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

const FEED_ABI = parseAbi([
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
  "function getRoundData(uint80) view returns (uint80, int256, uint256, uint256, uint80)",
]);

const client = createPublicClient({ transport: http(ROUNDS.rpcUrl) });
const read = (functionName, args = []) => client.readContract({ address: ROUNDS.address, abi: ABI, functionName, args });

export const hbar = (tiny) => Number(tiny) / TINY;
const shortOf = (addr) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;
export const link = (kind, id) => `${ROUNDS.explorer}/${kind}/${id}`;
export const hcsRecord = (sequence) => `${ROUNDS.mirrorUrl}/topics/${ROUNDS.topicId}/messages/${sequence}`;

export function paymentLink(txId) {
  const match = /^(\d+\.\d+\.\d+)@(\d+)\.(\d+)$/.exec(txId || "");
  return match ? link("transaction", `${match[1]}-${match[2]}-${match[3]}`) : null;
}

export function paidOf(paid) {
  const href = paymentLink(paid?.txId);
  return href ? { href, amountHbar: Number(paid.amountHbar), seller: String(paid.seller) } : undefined;
}
export const encode = (functionName, args = []) => encodeFunctionData({ abi: ABI, functionName, args });

export function commitmentOf(roundId, agent, probBps, salt) {
  return keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "address" }, { type: "uint256" }, { type: "bytes32" }],
      [BigInt(roundId), agent, BigInt(probBps), salt],
    ),
  );
}

export const secretMessage = (roundId) => `antera forecast secret\ncontract ${ROUNDS.contractId}\nround ${roundId}`;
export const saltOf = (signature) => keccak256(signature);

export function recoverProb(roundId, agent, salt, commitHash) {
  for (let p = 1_000; p <= 9_000; p += 1) {
    if (commitmentOf(roundId, agent, p, salt) === commitHash) return p;
  }
  return null;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function scoreboard(rounds) {
  const settled = rounds.filter((r) => r.phase === 3 && r.blend);
  const judged = settled.filter((r) => r.blend.judge !== null);
  return {
    rounds: settled.length,
    crowd: mean(settled.map((r) => brier(r.blend.crowd, r.up))),
    final: mean(settled.map((r) => brier(r.consensus, r.up))),
    judgedRounds: judged.length,
    judgeOnJudged: mean(judged.map((r) => brier(r.blend.judge, r.up))),
    crowdOnJudged: mean(judged.map((r) => brier(r.blend.crowd, r.up))),
    vaultVsHold: settled.reduce((a, r) => a + r.pnl, 0),
  };
}

export async function fetchPriceHistory(count = 40) {
  const feed = (functionName, args = []) => client.readContract({ address: ROUNDS.feed, abi: FEED_ABI, functionName, args });
  const latest = await feed("latestRoundData");
  const rows = await Promise.all(Array.from({ length: count }, (_, i) => feed("getRoundData", [latest[0] - BigInt(i)]).catch(() => null)));
  return rows.filter(Boolean).map((r) => ({ t: Number(r[3]), price: Number(r[1]) / 1e8 })).reverse();
}

async function readRound(id) {
  const [r, mix] = await Promise.all([read("getRound", [BigInt(id)]), read("blendOf", [BigInt(id)])]);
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
    blend: mix.finalBps > 0n ? { crowd: Number(mix.crowdBps) / 10_000, judge: mix.agent === ZERO ? null : Number(mix.aggregatorBps) / 10_000 } : null,
  };
}

const CUT_AT = { forecast: 200, blend: 160 };
const textOf = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));

export function wholeWords(text, cap) {
  if (!text || text.length !== cap || /[.!?…]$/.test(text)) return text;
  return `${text.slice(0, text.lastIndexOf(" "))}…`;
}

async function readTopic() {
  try {
    const res = await fetch(`${ROUNDS.mirrorUrl}/topics/${ROUNDS.topicId}/messages?order=desc&limit=100`);
    const { messages = [] } = await res.json();
    const reasons = new Map();
    const records = new Map();
    const notes = new Map();
    for (const m of messages) {
      try {
        const e = JSON.parse(textOf(m.message));
        if (e.contract !== ROUNDS.contractId) continue;
        if (e.kind === "forecast" && e.address) reasons.set(`${e.round}:${e.address.toLowerCase()}`, { text: wholeWords(e.rationale, CUT_AT.forecast), model: e.model, paid: paidOf(e.paid), at: m.consensus_timestamp });
        if (e.kind === "decision" || e.kind === "outcome") records.set(`${e.kind}:${e.round}`, Number(m.sequence_number));
        if (e.kind === "blend" && e.address && !notes.has(e.round)) notes.set(e.round, { text: wholeWords(e.reason, CUT_AT.blend), model: e.model });
        if (e.kind === "blend" && e.address) reasons.set(`${e.round}:${e.address.toLowerCase()}`, { text: wholeWords(e.reason, CUT_AT.blend), model: e.model, discount: e.discount, at: m.consensus_timestamp });
      } catch {}
    }
    return { reasons, records, notes, count: Number(messages[0]?.sequence_number || 0) };
  } catch {
    return { reasons: new Map(), records: new Map(), notes: new Map(), count: 0 };
  }
}

async function readAgents(roundId, addresses, fleet) {
  const named = new Map(fleet.filter((f) => f.address && f.kind !== "service").map((f) => [f.address.toLowerCase(), f]));
  return Promise.all(
    addresses.map(async (address) => {
      const [info, entry] = await Promise.all([read("agents", [address]), roundId ? read("entryOf", [BigInt(roundId), address]) : null]);
      const ens = named.get(address.toLowerCase()) || null;
      return {
        address,
        name: ens?.label || shortOf(address),
        ens,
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

const networkSec = () =>
  fetch(`${ROUNDS.mirrorUrl}/blocks?limit=1&order=desc`)
    .then((res) => res.json())
    .then((body) => Number(body.blocks[0].timestamp.to));

export async function fetchRoundsState(account) {
  const [status, config, addresses, spare, feed, blendSec, fleet] = await Promise.all([
    read("status"),
    read("config"),
    read("agentAddresses"),
    read("spareBalance"),
    client.readContract({ address: ROUNDS.feed, abi: FEED_ABI, functionName: "latestRoundData" }),
    read("blendSec"),
    fetchFleet(),
    syncClock(networkSec),
  ]);
  const roundId = Number(status.roundId);
  const ids = Array.from({ length: Math.min(roundId, 8) }, (_, i) => roundId - i);
  const [rounds, agents, mine, { reasons, records, notes, count }] = await Promise.all([
    Promise.all(ids.map(readRound)),
    readAgents(roundId, addresses, fleet),
    readMine(account, roundId),
    readTopic(),
  ]);
  for (const r of rounds) r.hcs = { decision: records.get(`decision:${r.id}`), outcome: records.get(`outcome:${r.id}`) };
  for (const r of rounds) r.note = notes.get(r.id) || null;
  for (const a of agents) a.reason = reasons.get(`${roundId}:${a.address.toLowerCase()}`) || null;
  return {
    roundId,
    hcsCount: count,
    phase: Number(status.phase),
    commitEnd: Number(status.commitEnd),
    revealEnd: Number(status.revealEnd),
    decideAt: Number(status.revealEnd) + Number(blendSec),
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
