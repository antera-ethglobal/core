import { RULES, crowdOf, payouts, shift, targetShare, viewOf } from "./rules";

const TICK_SEC = 60;
const SIGMA = 0.0025;
const DRIFTS = [-0.0007, 0, 0.0007];
const KEEP_TICKS = 70;
const KEEP_EVENTS = 40;
const KEEP_ROUNDS = 30;
const JUDGE = "judge";

const ROSTER = [
  { name: "trend", bond: 2, text: "follows the last 8 price moves" },
  { name: "meanrev", bond: 1.5, text: "bets the last move snaps back" },
  { name: "vol", bond: 1, text: "stays close to 50%" },
  { name: "echo", bond: 1.2, text: "repeats the last group view, louder" },
  { name: "llm", bond: 2, text: "reads the trend, stays humble" },
];

const clampProb = (p) => Math.min(0.9, Math.max(0.1, p));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function random(s) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let x = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function gaussian(s) {
  return Math.sqrt(-2 * Math.log(1 - random(s))) * Math.cos(2 * Math.PI * random(s));
}

const moveOver = (ticks, n) => {
  const from = ticks[Math.max(0, ticks.length - 1 - n)].price;
  return ticks[ticks.length - 1].price / from - 1;
};

const FORECASTERS = {
  trend: (s) => 0.5 + clamp(moveOver(s.ticks, 8) * 30, -0.4, 0.4),
  meanrev: (s) => 0.5 - clamp(moveOver(s.ticks, 3) * 45, -0.4, 0.4),
  vol: (s) => 0.5 + Math.sign(moveOver(s.ticks, 1)) * 0.04,
  echo: (s) => 0.5 + ((s.history[0]?.final ?? 0.5) - 0.5) * 2.2,
  llm: (s) => 0.5 + clamp(moveOver(s.ticks, 8) * 30, -0.4, 0.4) * 0.55,
};

function log(s, kind, text) {
  s.events = [{ id: `${s.t}-${s.events.length}-${text}`, t: s.t, kind, text }, ...s.events].slice(0, KEEP_EVENTS);
}

export const navOf = (vault, price) => vault.hbar + vault.usdc / price;

export function createSim(seed = 7) {
  const s = {
    seed,
    t: 0,
    price: 0.045,
    drift: 0,
    driftLeft: 0,
    nextTick: TICK_SEC,
    ticks: [],
    agents: [...ROSTER.map((a) => ({ ...a, rep: RULES.startRep, earned: 0 })), { name: JUDGE, bond: 1, text: "reads every forecast and record, may move the group 15 points", rep: RULES.startRep, earned: 0 }],
    vault: { hbar: 28, usdc: 22 * 0.045 },
    history: [],
    events: [],
    round: null,
  };
  for (let i = 0; i < 30; i += 1) priceTick(s, -(30 - i) * TICK_SEC);
  openRound(s);
  return s;
}

function priceTick(s, at) {
  if (s.driftLeft <= 0) {
    s.drift = DRIFTS[Math.floor(random(s) * DRIFTS.length)];
    s.driftLeft = 20 + Math.floor(random(s) * 40);
  }
  s.driftLeft -= 1;
  s.price *= Math.exp(s.drift + SIGMA * gaussian(s));
  s.ticks = [...s.ticks, { t: at, price: s.price }].slice(-KEEP_TICKS);
}

function openRound(s) {
  const id = (s.round?.id ?? 0) + 1;
  const start = s.t;
  const commitEnd = start + RULES.commitSec;
  const revealEnd = commitEnd + RULES.revealSec;
  const decideAt = revealEnd + RULES.blendSec;
  s.round = {
    id,
    start,
    commitEnd,
    revealEnd,
    decideAt,
    settleAt: decideAt + RULES.horizonSec,
    stage: "open",
    forecasts: s.agents
      .filter((a) => a.name !== JUDGE && a.rep >= RULES.pruneBelow)
      .map((a, i) => ({ name: a.name, bond: a.bond, rep: a.rep, prob: null, sealAt: start + 20 + i * 35, revealAt: commitEnd + 15 + i * 25, sealed: false, revealed: false })),
    judge: null,
  };
  log(s, "open", `Round #${id} opens. Agents have 4 minutes to seal.`);
}

function seal(s, f) {
  f.sealed = true;
  f.hidden = clampProb(FORECASTERS[f.name](s));
  s.agents.find((a) => a.name === f.name).earned -= f.bond;
  log(s, "seal", `${f.name} sealed a forecast with ${f.bond} HBAR`);
}

function reveal(s, f) {
  f.revealed = true;
  f.prob = f.hidden;
  log(s, "reveal", `${f.name} revealed ${Math.round(f.prob * 100)}% up`);
}

function judgeOf(s) {
  const r = s.round;
  const trusted = r.forecasts.map((f) => ({ ...f, rep: f.rep < RULES.startRep ? f.rep / 2 : f.rep }));
  const opinion = clampProb(0.5 + (crowdOf(trusted) - 0.5) * 0.7);
  const agent = s.agents.find((a) => a.name === JUDGE);
  agent.earned -= agent.bond;
  r.judge = { prob: opinion, bond: agent.bond, rep: agent.rep };
  log(s, "judge", `judge read ${r.forecasts.length} forecasts, says ${Math.round(opinion * 100)}% and bonds 1 HBAR`);
}

function trade(s, target, view) {
  const v = s.vault;
  const want = navOf(v, s.price) * target;
  if (want > v.hbar && view !== "fall") {
    const diff = Math.min(want - v.hbar, RULES.maxPosition, v.usdc / s.price);
    if (diff < RULES.minTrade) return 0;
    v.usdc -= diff * s.price;
    v.hbar += diff * (1 - RULES.swapFee);
    return diff * (1 - RULES.swapFee);
  }
  if (want < v.hbar && view !== "rise") {
    const diff = Math.min(v.hbar - want, RULES.maxPosition);
    if (diff < RULES.minTrade) return 0;
    v.hbar -= diff;
    v.usdc += diff * s.price * (1 - RULES.swapFee);
    return -diff;
  }
  return 0;
}

function decide(s) {
  const r = s.round;
  r.crowd = crowdOf(r.forecasts);
  r.final = r.judge ? shift(r.crowd, r.judge.prob, r.judge.rep) : r.crowd;
  r.target = targetShare(r.final);
  r.before = { ...s.vault };
  r.entry = s.price;
  r.traded = trade(s, r.target, viewOf(r.final));
  r.stage = "wait";
  const move = r.traded > 0 ? `bought ${r.traded.toFixed(1)} HBAR` : r.traded < 0 ? `sold ${(-r.traded).toFixed(1)} HBAR` : "held";
  log(s, "decide", `crowd ${Math.round(r.crowd * 100)}% → final ${Math.round(r.final * 100)}%. Vault ${move}.`);
}

function settle(s) {
  const r = s.round;
  const up = s.price > r.entry;
  const pnl = navOf(s.vault, s.price) - (r.before.hbar + r.before.usdc / s.price);
  const entries = [...r.forecasts, ...(r.judge ? [{ name: JUDGE, ...r.judge }] : [])];
  const paid = payouts(entries, up, pnl);
  const bonds = entries.reduce((a, e) => a + e.bond, 0);
  s.vault.hbar += bonds - paid.reduce((a, e) => a + e.paid, 0);
  for (const e of paid) Object.assign(s.agents.find((a) => a.name === e.name), { rep: e.rep, earned: s.agents.find((a) => a.name === e.name).earned + e.paid });
  s.history = [{ id: r.id, crowd: r.crowd, judge: r.judge?.prob ?? null, final: r.final, up, pnl, traded: r.traded, entry: r.entry, exit: s.price, scores: paid }, ...s.history].slice(0, KEEP_ROUNDS);
  log(s, up ? "up" : "down", `Price went ${up ? "up" : "down"}. Vault ${pnl >= 0 ? "+" : ""}${pnl.toFixed(3)} HBAR vs holding. Best: ${[...paid].sort((a, b) => b.score - a.score)[0].name}.`);
  openRound(s);
}

const nextDeadline = (s) => {
  const r = s.round;
  const pending = r.forecasts.flatMap((f) => [f.sealed ? Infinity : f.sealAt, f.revealed ? Infinity : f.revealAt]);
  const judgeAt = r.judge ? Infinity : r.decideAt - RULES.judgeLeadSec;
  return Math.min(s.nextTick, ...pending, judgeAt, r.stage === "wait" ? r.settleAt : r.decideAt);
};

function fire(s) {
  const r = s.round;
  if (s.t >= s.nextTick) {
    priceTick(s, s.t);
    s.nextTick += TICK_SEC;
  }
  r.forecasts.filter((f) => !f.sealed && s.t >= f.sealAt).forEach((f) => seal(s, f));
  r.forecasts.filter((f) => !f.revealed && s.t >= f.revealAt).forEach((f) => reveal(s, f));
  if (!r.judge && s.t >= r.decideAt - RULES.judgeLeadSec) judgeOf(s);
  if (r.stage !== "wait" && s.t >= r.decideAt) decide(s);
  else if (r.stage === "wait" && s.t >= r.settleAt) settle(s);
}

export function stageAt(s) {
  const r = s.round;
  if (r.stage === "wait") return "hold";
  if (s.t < r.commitEnd) return "seal";
  if (s.t < r.revealEnd) return "reveal";
  return "blend";
}

export function advance(prev, dtSec) {
  const s = structuredClone(prev);
  const end = s.t + dtSec;
  while (nextDeadline(s) <= end) {
    s.t = nextDeadline(s);
    fire(s);
  }
  s.t = end;
  return s;
}
