import { resolveHbarUsd } from "./ports/priceFeed";
import { fetchContractEntityId, fetchScheduleExecution } from "./ports/scheduleProof";

export const LIVE_COORDINATES = {
  network: "Hedera Testnet",
  chainId: 296,
  rpcUrl: "https://testnet.hashio.io/api",
  mirrorBaseUrl: "https://testnet.mirrornode.hedera.com/api/v1",
  explorerBaseUrl: "https://hashscan.io/testnet",
  githubUrl: "https://github.com/antera-ethglobal/core",
  erc8004CardPath: "/.well-known/agent-registration.json",
  vaultAddress: "0x4C61618a57173d0cE3ad0FA7a9826C00739E7d11",
  registryAddress: "0x5B721fb32E6B91ed7b8fe70f04A4123a0A4C9883",
  chainlinkHbarUsd: "0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a",
  priceSource: process.env.NEXT_PUBLIC_PRICE_SOURCE === "chainlink" ? "chainlink" : "mirror",
  schedulePrecompile: "0x000000000000000000000000000000000000016b",
  topicId: "0.0.11724547",
  commitTag: "v2 · 68db120",
  defaultServiceUrl:
    typeof process !== "undefined" && process.env?.NEXT_PUBLIC_SERVICE_URL
      ? process.env.NEXT_PUBLIC_SERVICE_URL
      : "http://127.0.0.1:4040",
  verifiedDeployment: {
    depositTxHash: "0xdddb2a49a10ad1bf6d6c0cd825f9b925e8086d7c4065c44644176e5c70f0e540",
    roundOneOpenTxHash: "0xcd0d8480119b66fcaad882af074a4ffc873be8ddc5824c7fdd8a78f9f5c52385",
    roundOneSchedule: "0x0000000000000000000000000000000000b2E713",
  },
};

const SELECTORS = {
  vaultPrincipal: "0x428bae13",
  totalProtectedLosses: "0x1397b283",
  totalNetProfit: "0x383412f3",
  roundCount: "0x127f0b3f",
  activeRoundId: "0xd86005f6",
  getRound: "0x8f1327c0",
  getAllAgents: "0x860e4ac6",
  getAgent: "0xfb3551ff",
  maxCapitalFor: "0xb024c7aa",
  latestRoundData: "0xfeaf968c",
};

const TINYBARS_PER_HBAR = 100_000_000;

function strip0x(hex) {
  if (!hex || typeof hex !== "string") return "";
  return hex.startsWith("0x") ? hex.slice(2) : hex;
}

function readWord(rawHex, wordIndex) {
  const clean = strip0x(rawHex);
  const start = wordIndex * 64;
  return clean.slice(start, start + 64).padStart(64, "0");
}

function wordToBigInt(word) {
  if (!word) return 0n;
  return BigInt("0x" + word);
}

function wordToNumber(word) {
  return Number(wordToBigInt(word));
}

function wordToAddress(word) {
  return "0x" + word.slice(24).toLowerCase();
}

function wordToBool(word) {
  return wordToBigInt(word) !== 0n;
}

function padUint256(value) {
  return BigInt(value).toString(16).padStart(64, "0");
}

function padAddress(address) {
  return strip0x(address).toLowerCase().padStart(64, "0");
}

function decodeDynamicString(cleanHex, tupleBaseByteOffset, relOffsetBytes) {
  const lenHexStart = (tupleBaseByteOffset + relOffsetBytes) * 2;
  const byteLen = Number(BigInt("0x" + (cleanHex.slice(lenHexStart, lenHexStart + 64) || "0")));
  if (!byteLen || byteLen > 4096) return "";
  const dataHexStart = lenHexStart + 64;
  const dataHex = cleanHex.slice(dataHexStart, dataHexStart + byteLen * 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i += 1) {
    bytes[i] = parseInt(dataHex.slice(i * 2, i * 2 + 2) || "00", 16);
  }
  return new TextDecoder().decode(bytes);
}

function decodeAddressArray(rawHex) {
  const clean = strip0x(rawHex);
  if (clean.length < 128) return [];
  const count = wordToNumber(readWord(clean, 1));
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(wordToAddress(readWord(clean, 2 + i)));
  }
  return out;
}

function decodeAgentProfile(address, rawProfileHex, rawAllowanceHex) {
  const clean = strip0x(rawProfileHex);
  if (clean.length < 64 * 8) {
    return {
      address,
      uaid: "",
      metadataUri: "",
      score: 0,
      wins: 0,
      losses: 0,
      registered: false,
      pruned: false,
      maxCapitalHbar: 0,
    };
  }
  const tupleBaseBytes = wordToNumber(readWord(clean, 0));
  const baseWord = tupleBaseBytes / 32;
  const uaidOffset = wordToNumber(readWord(clean, baseWord));
  const metaOffset = wordToNumber(readWord(clean, baseWord + 1));
  const score = wordToNumber(readWord(clean, baseWord + 2));
  const wins = wordToNumber(readWord(clean, baseWord + 3));
  const losses = wordToNumber(readWord(clean, baseWord + 4));
  const registered = wordToBool(readWord(clean, baseWord + 5));
  const pruned = wordToBool(readWord(clean, baseWord + 6));
  const uaid = decodeDynamicString(clean, tupleBaseBytes, uaidOffset);
  const metadataUri = decodeDynamicString(clean, tupleBaseBytes, metaOffset);
  const allowanceTiny = rawAllowanceHex ? Number(wordToBigInt(readWord(rawAllowanceHex, 0))) : 0;

  return {
    address,
    uaid,
    metadataUri,
    score,
    wins,
    losses,
    registered,
    pruned,
    maxCapitalHbar: allowanceTiny / TINYBARS_PER_HBAR,
  };
}

function decodeRound(rawHex) {
  const clean = strip0x(rawHex);
  if (clean.length < 64 * 16) return null;
  const id = wordToNumber(readWord(clean, 0));
  const agent = wordToAddress(readWord(clean, 1));
  const capitalAllocated = Number(wordToBigInt(readWord(clean, 2))) / TINYBARS_PER_HBAR;
  const bondLocked = Number(wordToBigInt(readWord(clean, 3))) / TINYBARS_PER_HBAR;
  const tokensBought = Number(wordToBigInt(readWord(clean, 4))) / TINYBARS_PER_HBAR;
  const openedAt = wordToNumber(readWord(clean, 5));
  const deadline = wordToNumber(readWord(clean, 6));
  const scheduledSecond = wordToNumber(readWord(clean, 7));
  const scheduleAddress = wordToAddress(readWord(clean, 8));
  const confidenceBps = wordToNumber(readWord(clean, 9));
  const thesisHash = "0x" + readWord(clean, 10);
  const open = wordToBool(readWord(clean, 11));
  const settled = wordToBool(readWord(clean, 12));
  const capitalReturned = Number(wordToBigInt(readWord(clean, 13))) / TINYBARS_PER_HBAR;
  const bondSlashed = Number(wordToBigInt(readWord(clean, 14))) / TINYBARS_PER_HBAR;
  const agentReward = Number(wordToBigInt(readWord(clean, 15))) / TINYBARS_PER_HBAR;

  const grossDelta = capitalReturned - capitalAllocated;
  const vaultImpact = settled
    ? capitalReturned >= capitalAllocated
      ? grossDelta - agentReward
      : -Math.max(0, capitalAllocated - capitalReturned - bondSlashed)
    : 0;

  return {
    id,
    agent,
    capitalAllocated,
    bondLocked,
    tokensBought,
    openedAt,
    deadline,
    scheduledSecond,
    scheduleAddress,
    confidenceBps,
    thesisHash,
    open,
    settled,
    capitalReturned,
    bondSlashed,
    agentReward,
    grossDelta,
    vaultImpact,
    vaultProtected: settled && bondSlashed > 0 && vaultImpact >= -1e-9,
  };
}

async function rpcBatchCall(calls) {
  const payload = calls.map((c, index) => ({
    jsonrpc: "2.0",
    id: index + 1,
    method: "eth_call",
    params: [{ to: c.to, data: c.data }, "latest"],
  }));

  const response = await fetch(LIVE_COORDINATES.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`RPC HTTP ${response.status}`);
  }

  const results = await response.json();
  const list = Array.isArray(results) ? results : [results];
  const byId = new Map();
  for (const item of list) {
    byId.set(item.id, item.result || "0x");
  }
  return calls.map((_, index) => byId.get(index + 1) || "0x");
}

function decodeBase64Utf8(b64) {
  if (!b64) return "";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function fetchMirrorAuditMessages(limit = 25) {
  const url = `${LIVE_COORDINATES.mirrorBaseUrl}/topics/${LIVE_COORDINATES.topicId}/messages?order=desc&limit=${limit}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Mirror HTTP ${res.status}`);
  }
  const body = await res.json();
  const messages = [];

  for (const item of body.messages || []) {
    const rawText = decodeBase64Utf8(item.message);
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { type: "RAW_MESSAGE", rawText };
    }
    messages.push({
      sequence: Number(item.sequence_number),
      consensusTimestamp: item.consensus_timestamp,
      payerAccountId: item.payer_account_id || "",
      payload: parsed,
    });
  }

  return messages;
}

function extractLabelFromAgent(agent, hcsMessages) {
  const addrLower = agent.address.toLowerCase();
  for (const msg of hcsMessages) {
    const p = msg.payload || {};
    const candidateAddr = (p.ownerAddress || p.address || p.chosenAddress || "").toLowerCase();
    if (candidateAddr === addrLower && (p.ensName || p.chosenAgent)) {
      return p.ensName || p.chosenAgent;
    }
  }
  if (agent.metadataUri && agent.metadataUri.includes(".eth")) {
    const match = agent.metadataUri.match(/([a-z0-9-]+\.[a-z0-9.-]+\.eth)/i);
    if (match) return match[1];
  }
  if (agent.uaid) {
    const parts = agent.uaid.split(":");
    return parts[parts.length - 1] || agent.address.slice(0, 10);
  }
  return `${agent.address.slice(0, 6)}…${agent.address.slice(-4)}`;
}

function hasScheduleAddress(address) {
  return Boolean(address) && !/^0x0+$/.test(address);
}

async function attachScheduleProofs(rounds) {
  const candidates = rounds.filter((r) => r.settled && hasScheduleAddress(r.scheduleAddress));
  if (!candidates.length) return rounds.map((r) => ({ ...r, executedByNetwork: false }));
  const base = LIVE_COORDINATES.mirrorBaseUrl;
  const vaultId = await fetchContractEntityId(base, LIVE_COORDINATES.vaultAddress).catch(() => null);
  const proofs = await Promise.all(
    candidates.map((r) => fetchScheduleExecution(base, r.scheduleAddress, vaultId).catch(() => null)),
  );
  const byId = new Map(candidates.map((r, i) => [r.id, proofs[i]]));
  return rounds.map((r) => ({ ...r, executedByNetwork: Boolean(byId.get(r.id)?.executedByNetwork) }));
}

export async function fetchLiveChainSnapshot() {
  const started = performance.now();

  const [headResults, hcsMessages, priceQuote] = await Promise.all([
    rpcBatchCall([
      { to: LIVE_COORDINATES.vaultAddress, data: SELECTORS.vaultPrincipal },
      { to: LIVE_COORDINATES.vaultAddress, data: SELECTORS.totalProtectedLosses },
      { to: LIVE_COORDINATES.vaultAddress, data: SELECTORS.totalNetProfit },
      { to: LIVE_COORDINATES.vaultAddress, data: SELECTORS.roundCount },
      { to: LIVE_COORDINATES.vaultAddress, data: SELECTORS.activeRoundId },
      { to: LIVE_COORDINATES.registryAddress, data: SELECTORS.getAllAgents },
    ]),
    fetchMirrorAuditMessages(30),
    resolveHbarUsd({
      rpcUrl: LIVE_COORDINATES.rpcUrl,
      mirrorBaseUrl: LIVE_COORDINATES.mirrorBaseUrl,
      chainlinkAddress: LIVE_COORDINATES.chainlinkHbarUsd,
      prefer: LIVE_COORDINATES.priceSource,
    }),
  ]);

  const vaultPrincipalHbar = Number(wordToBigInt(readWord(headResults[0], 0))) / TINYBARS_PER_HBAR;
  const totalProtectedLossesHbar =
    Number(wordToBigInt(readWord(headResults[1], 0))) / TINYBARS_PER_HBAR;
  const totalNetProfitHbar = Number(wordToBigInt(readWord(headResults[2], 0))) / TINYBARS_PER_HBAR;
  const roundCount = wordToNumber(readWord(headResults[3], 0));
  const activeRoundId = wordToNumber(readWord(headResults[4], 0));
  const agentAddresses = decodeAddressArray(headResults[5]);

  const hbarUsd = priceQuote.hbarUsd;
  const priceSource = priceQuote.source;
  const priceUpdatedAtSec = priceQuote.updatedAtSec;

  const detailCalls = [];
  for (const addr of agentAddresses) {
    detailCalls.push({
      to: LIVE_COORDINATES.registryAddress,
      data: SELECTORS.getAgent + padAddress(addr),
    });
    detailCalls.push({
      to: LIVE_COORDINATES.registryAddress,
      data: SELECTORS.maxCapitalFor + padAddress(addr) + padUint256(TINYBARS_PER_HBAR),
    });
  }

  const maxRoundsToRead = Math.min(roundCount, 12);
  const roundIds = [];
  for (let id = roundCount; id >= 1 && roundIds.length < maxRoundsToRead; id -= 1) {
    roundIds.push(id);
    detailCalls.push({
      to: LIVE_COORDINATES.vaultAddress,
      data: SELECTORS.getRound + padUint256(id),
    });
  }

  const detailResults = detailCalls.length > 0 ? await rpcBatchCall(detailCalls) : [];

  const agents = [];
  let cursor = 0;
  for (const addr of agentAddresses) {
    const rawProfile = detailResults[cursor];
    const rawAllowance = detailResults[cursor + 1];
    cursor += 2;
    const decoded = decodeAgentProfile(addr, rawProfile, rawAllowance);
    agents.push({
      ...decoded,
      ensName: extractLabelFromAgent(decoded, hcsMessages),
    });
  }

  const agentByAddress = new Map(agents.map((a) => [a.address.toLowerCase(), a]));

  const rounds = [];
  for (const rId of roundIds) {
    const rawRound = detailResults[cursor];
    cursor += 1;
    const round = decodeRound(rawRound);
    if (!round) continue;

    const matchingAgent = agentByAddress.get(round.agent.toLowerCase());
    const hcsThesis = hcsMessages.find(
      (m) =>
        m.payload &&
        (m.payload.roundId === rId ||
          (m.payload.rationale &&
            matchingAgent &&
            m.payload.ensName === matchingAgent.ensName)),
    );
    const hcsSettle = hcsMessages.find(
      (m) => m.payload && m.payload.roundId === rId && m.payload.newScore !== undefined,
    );

    rounds.push({
      ...round,
      agentName: matchingAgent?.ensName || `${round.agent.slice(0, 6)}…${round.agent.slice(-4)}`,
      rationale: hcsThesis?.payload?.rationale || null,
      hcsSequence: hcsSettle?.sequence || hcsThesis?.sequence || null,
      hcsConsensusTimestamp:
        hcsSettle?.consensusTimestamp || hcsThesis?.consensusTimestamp || null,
      modelSource: hcsThesis?.payload?.modelSource || null,
      newScore: hcsSettle?.payload?.newScore ?? matchingAgent?.score ?? null,
      wasPruned: Boolean(hcsSettle?.payload?.pruned),
      openTxHash:
        rId === 1 ? LIVE_COORDINATES.verifiedDeployment.roundOneOpenTxHash : null,
    });
  }

  const provenRounds = await attachScheduleProofs(rounds);

  const x402Entries = hcsMessages
    .filter((m) => m.payload?.type === "X402_SETTLEMENT")
    .map((m) => ({
      sequence: m.sequence,
      payer: m.payload.payer,
      payee: m.payload.payee,
      amountHbar: Number(m.payload.amountHbar || 0),
      txId: m.payload.txId || "",
      consensusTimestamp: m.consensusTimestamp,
    }));

  const vaultLostHbar = rounds.reduce(
    (acc, r) => acc + (r.vaultImpact < 0 ? Math.abs(r.vaultImpact) : 0),
    0,
  );

  return {
    fetchedAt: Date.now(),
    latencyMs: Math.round(performance.now() - started),
    vaultPrincipalHbar,
    totalProtectedLossesHbar,
    totalNetProfitHbar,
    vaultLostHbar,
    roundCount,
    activeRoundId,
    hbarUsd,
    priceSource,
    priceUpdatedAtSec,
    agents,
    rounds: provenRounds,
    hcsMessages,
    x402Entries,
  };
}

export async function checkServiceHealth(serviceUrl = LIVE_COORDINATES.defaultServiceUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1600);
  try {
    const res = await fetch(`${serviceUrl}/api/health`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);
    if (!res.ok) return { online: false };
    const data = await res.json();
    return { online: Boolean(data.ok), ...data };
  } catch {
    clearTimeout(timeout);
    return { online: false };
  }
}

export function subscribeServiceEvents(
  serviceUrl = LIVE_COORDINATES.defaultServiceUrl,
  onEvent,
  onDisconnect,
) {
  if (typeof window === "undefined" || typeof EventSource === "undefined") {
    return () => {};
  }
  const source = new EventSource(`${serviceUrl}/api/stream`);
  source.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(ev.data);
      onEvent?.(parsed);
    } catch {
      return;
    }
  };
  source.onerror = () => {
    onDisconnect?.();
  };
  return () => source.close();
}

export async function triggerLiveRound(
  serviceUrl = LIVE_COORDINATES.defaultServiceUrl,
  params = {},
) {
  const res = await fetch(`${serviceUrl}/api/live/open-round`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Failed to open live round");
  }
  return data;
}

export async function killWorkerService(serviceUrl = LIVE_COORDINATES.defaultServiceUrl) {
  const res = await fetch(`${serviceUrl}/api/service/kill`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ reason: "ui_pull_the_plug" }),
  });
  return res.json();
}
