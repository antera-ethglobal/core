const { ethers } = require("ethers");
const { clampBps } = require("./forecasters");
const { PHASE, GAS } = require("./agent");
const { marketLines } = require("./marketText");
const { isJudgeTime, canStillSend } = require("./judgeWindow");

const PROMPT_VERSION = "blend-v3";
const RECORD_DEPTH = 5;
const CLAIM_AT = 2n * 100_000_000n;
const BLEND_GAS = 400_000;
const REASON_MAX = 320;

const brierOf = (probBps, up) => 1 - ((up ? 10_000 - probBps : probBps) / 10_000) ** 2;

async function settledBefore(rounds, roundId) {
  const ids = [];
  for (let r = roundId - 1n; r >= 1n && r >= roundId - BigInt(RECORD_DEPTH); r--) ids.push(r);
  const past = await Promise.all(ids.map(async (id) => ({ id, round: await rounds.getRound(id) })));
  return past.filter((p) => Number(p.round.phase) === PHASE.Settled);
}

async function recordOf(rounds, past, address) {
  const entries = await Promise.all(past.map((p) => rounds.entryOf(p.id, address)));
  const scores = past.flatMap((p, i) => (entries[i].revealed ? [brierOf(Number(entries[i].probBps), p.round.up)] : []));
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  return { pastRounds: scores.length, pastBrier: avg === null ? null : Number(avg.toFixed(3)) };
}

async function rowOf(rounds, roundId, past, nameOf, address) {
  const entry = await rounds.entryOf(roundId, address);
  if (!entry.revealed) return null;
  const [info, record] = await Promise.all([rounds.agents(address), recordOf(rounds, past, address)]);
  return {
    agent: nameOf(address),
    saysUpPct: Number(entry.probBps) / 100,
    bondHbar: Number(ethers.formatUnits(entry.bond, 8)),
    reputation: Number(info.reputation) / 10_000,
    ...record,
  };
}

async function buildTable(rounds, roundId, nameOf, self) {
  const [round, past] = await Promise.all([rounds.getRound(roundId), settledBefore(rounds, roundId)]);
  const others = round.agents.filter((address) => address.toLowerCase() !== self.toLowerCase());
  const rows = await Promise.all(others.map((address) => rowOf(rounds, roundId, past, nameOf, address)));
  return rows.filter(Boolean).sort((a, b) => a.agent.localeCompare(b.agent));
}

function crowdPct(rows) {
  const weight = (r) => r.bondHbar * r.reputation;
  const total = rows.reduce((a, r) => a + weight(r), 0);
  return total === 0 ? 50 : rows.reduce((a, r) => a + weight(r) * r.saysUpPct, 0) / total;
}

function buildPrompt(rows, prices, maxShiftPct, market) {
  return [
    "Several agents staked their own HBAR on whether Chainlink HBAR/USD will be higher at the end of this round.",
    "You see only numbers. Combine them into one probability that the price goes up.",
    `Plain crowd view (bond x reputation weighted): ${crowdPct(rows).toFixed(1)}% up.`,
    `Agents, one JSON object per line:\n${rows.map((r) => JSON.stringify(r)).join("\n")}`,
    `Recent Chainlink HBAR/USD updates, oldest first: ${prices.map((p) => p.toFixed(6)).join(", ")}.`,
    ...marketLines(market),
    "Guidance: trust agents with better past Brier scores (closer to 1) more; agents that say the same number may be copying each other, count them once; when agents disagree strongly and records are thin, stay near 50%.",
    `The contract moves the crowd view toward yours by at most ${maxShiftPct} points, scaled by your own record. You also stake HBAR and are scored with the Brier rule.`,
    'Reply with JSON only: {"probabilityUp": number between 0.1 and 0.9, "discount": [agent names you trusted less], "reason": "one sentence of at most 30 words"}',
  ].join("\n");
}

function shorten(text, max = REASON_MAX) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : cut;
}

function parseReply(json, rows) {
  const p = Number(json.probabilityUp);
  if (!Number.isFinite(p)) throw new Error("no probabilityUp");
  const known = new Set(rows.map((r) => r.agent));
  const discount = (Array.isArray(json.discount) ? json.discount : []).map(String).filter((n) => known.has(n));
  return { probBps: clampBps(p * 10_000), discount, reason: shorten(String(json.reason || "")) };
}

const wallClock = () => Math.floor(Date.now() / 1000);

function createAggregator({ name, wallet, rounds, bondHbar, weibarsPerUnit, llm, nameOf, maxShiftPct, log, publish, clock = wallClock }) {
  const address = wallet.address;
  const contract = rounds.connect(wallet);
  const bond = BigInt(Math.round(bondHbar * 1e8)) * weibarsPerUnit;

  async function send(label, txPromise) {
    const receipt = await (await txPromise).wait();
    log(name, `${label} ${receipt.hash}`);
    return receipt;
  }

  async function blendRound(status, decideAt, { prices, market }) {
    const rows = await buildTable(rounds, status.roundId, nameOf, address);
    if (rows.length === 0) return log(name, `r${status.roundId}: no revealed agents, staying out`);
    const view = parseReply(await llm.ask(buildPrompt(rows, prices, maxShiftPct, market)), rows);
    if (!canStillSend(clock(), decideAt)) return log(name, `r${status.roundId}: the view came too late to land before decide, staying out`);
    await send(`blend r${status.roundId} ${view.probBps / 100}%`, contract.blend(view.probBps, { value: bond, gasLimit: BLEND_GAS }));
    await publish({
      kind: "blend",
      round: Number(status.roundId),
      agent: name,
      address,
      probBps: view.probBps,
      crowdBps: Math.round(crowdPct(rows) * 100),
      discount: view.discount,
      reason: view.reason,
      model: llm.model,
      prompt: PROMPT_VERSION,
      inputHash: ethers.id(JSON.stringify(market ? { rows, market } : rows)),
    });
  }

  async function tick(status, now, context) {
    if (!llm.available) return;
    const me = await rounds.agents(address);
    if (!me.joined) return send("join", contract.join({ gasLimit: GAS.join }));
    if ((await rounds.pending(address)) >= CLAIM_AT) await send("claim", contract.claim({ gasLimit: GAS.claim }));
    if (Number(status.phase) !== PHASE.Open) return;
    if ((await rounds.aggregator()).toLowerCase() !== address.toLowerCase()) return;
    const decideAt = Number(await rounds.decideAt(status.roundId));
    if (!isJudgeTime(now, Number(status.revealEnd), decideAt)) return;
    if ((await rounds.entryOf(status.roundId, address)).bond !== 0n) return;
    await blendRound(status, decideAt, context);
  }

  return { name, address, tick };
}

module.exports = { createAggregator, buildTable, buildPrompt, parseReply, crowdPct, PROMPT_VERSION };
