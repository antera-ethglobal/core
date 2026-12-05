const { ethers } = require("ethers");
const { PHASE } = require("./agent");

const LOOKBACK = 3n;
const SEED_LIMIT = 100;

const keyOf = (kind, round) => `${kind}:${round}`;
const price = (raw) => Number(raw) / 1e8;

function actionOf(traded) {
  if (traded > 0n) return "buy";
  if (traded < 0n) return "sell";
  return "hold";
}

async function decisionOf(rounds, roundId, round) {
  const mix = await rounds.blendOf(roundId);
  return {
    kind: "decision",
    round: Number(roundId),
    crowdBps: Number(mix.crowdBps),
    judgeBps: mix.agent === ethers.ZeroAddress ? null : Number(mix.aggregatorBps),
    finalBps: Number(round.consensusBps),
    targetHbarBps: Number(round.targetHbarBps),
    action: actionOf(round.traded),
    tradedHbar: Number(ethers.formatUnits(round.traded < 0n ? -round.traded : round.traded, 8)),
    entryPrice: price(round.entryPrice),
  };
}

async function outcomeOf(rounds, roundId, round, nameOf) {
  if (Number(round.phase) === PHASE.Voided) return { kind: "outcome", round: Number(roundId), result: "void" };
  const agents = [];
  for (const address of round.agents) {
    const entry = await rounds.entryOf(roundId, address);
    const reputation = (await rounds.agents(address)).reputation;
    agents.push([nameOf(address), entry.revealed ? Number(entry.probBps) : null, Number(reputation)]);
  }
  return {
    kind: "outcome",
    round: Number(roundId),
    result: round.up ? "up" : "down",
    entryPrice: price(round.entryPrice),
    exitPrice: price(round.exitPrice),
    vaultPnlHbar: Number(ethers.formatUnits(round.pnl, 8)),
    agents,
  };
}

function due(round) {
  const phase = Number(round.phase);
  const decided = phase === PHASE.Decided || phase === PHASE.Settled;
  const closed = phase === PHASE.Settled || phase === PHASE.Voided;
  return { decided, closed };
}

function createRecorder({ rounds, nameOf, publish, readRecent, contractId, log, onOutcome = async () => {} }) {
  const done = new Set();
  let seeded = false;

  async function seed() {
    for (const m of await readRecent(SEED_LIMIT)) {
      const e = m.payload;
      if (e && e.contract === contractId && (e.kind === "decision" || e.kind === "outcome")) done.add(keyOf(e.kind, e.round));
    }
    seeded = true;
  }

  async function record(entry) {
    const key = keyOf(entry.kind, entry.round);
    if (done.has(key)) return;
    const receipt = await publish(entry);
    done.add(key);
    log("arena", `hcs ${entry.kind} r${entry.round}`);
    if (entry.kind === "outcome") await onOutcome(entry, receipt);
  }

  async function tick(status) {
    if (!seeded) await seed();
    const last = status.roundId;
    for (let id = last > LOOKBACK ? last - LOOKBACK + 1n : 1n; id <= last; id++) {
      const round = await rounds.getRound(id);
      const { decided, closed } = due(round);
      if (decided && !done.has(keyOf("decision", id))) await record(await decisionOf(rounds, id, round));
      if (closed && !done.has(keyOf("outcome", id))) await record(await outcomeOf(rounds, id, round, nameOf));
    }
  }

  return { tick };
}

module.exports = { createRecorder };
