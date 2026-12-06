import {
  crowdOf,
  type Forecaster,
  forecasters,
  judge,
  type Phase,
  phases,
  prices,
  round,
  target,
  trade,
} from "./mock";


export type PricePoint = { t: number; price: number };

export type RoundData = {
  n: number;
  opensAt: number;
  entryPrice: number;
  exitPrice: number;
  forecasters: Forecaster[];
  judge: typeof judge;
  prices: PricePoint[];
  trade: { side: string; hbar: number };
  vault: number;
};

export const current: RoundData = {
  n: round.n,
  opensAt: round.opensAt.h * 60 + round.opensAt.m,
  entryPrice: round.entryPrice,
  exitPrice: round.exitPrice,
  forecasters,
  judge,
  prices,
  trade,
  vault: (target - 0.5) * (round.exitPrice / round.entryPrice - 1),
};

export const after = (phase: Phase, other: Phase) => phases.indexOf(phase) >= phases.indexOf(other);

export function timeAt(opensAt: number, minutes: number) {
  const total = Math.round((opensAt + minutes) * 60);
  const day = ((total % 86400) + 86400) % 86400;
  const h = Math.floor(day / 3600);
  const m = Math.floor((day % 3600) / 60);
  const s = day % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function revealedIn(r: RoundData, phase: Phase) {
  return r.forecasters.filter((f) => {
    if (f.p === null) return false;
    if (phase === "Seal") return false;
    if (phase === "Reveal") return f.early;
    return true;
  });
}

export const decisionOf = (r: RoundData) =>
  crowdOf(revealedIn(r, "Judge"))! + r.judge.correction / 100;
export const outcomeOf = (r: RoundData): 0 | 1 => (r.exitPrice > r.entryPrice ? 1 : 0);
export const judgeCapOf = (r: RoundData) => 15 * r.judge.record;

export function projectedIn(r: RoundData, outcome: 0 | 1) {
  const revealed = revealedIn(r, "Judge");
  const score = (p: number) => 1 - (p - outcome) ** 2;
  const bonded = revealed.reduce((sum, f) => sum + f.bond, 0);
  const avg = revealed.reduce((sum, f) => sum + f.bond * score(f.p!), 0) / bonded;
  return {
    agents: new Map(
      r.forecasters.map((f) => [f.name, f.p === null ? -f.bond : f.bond * (score(f.p) - avg)]),
    ),
    judge: r.judge.bond * (score(decisionOf(r)) - avg),
  };
}

export function settledIn(r: RoundData) {
  const outcome = outcomeOf(r);
  const changes = projectedIn(r, outcome);
  return {
    agents: r.forecasters.map((f) => ({
      ...f,
      score: f.p === null ? null : 1 - (f.p - outcome) ** 2,
      change: changes.agents.get(f.name)!,
    })),
    judge: { score: 1 - (decisionOf(r) - outcome) ** 2, change: changes.judge },
  };
}

export function weightIn(r: RoundData, f: Forecaster, phase: Phase) {
  const pool = phase === "Seal" || phase === "Reveal" ? r.forecasters : revealedIn(r, "Judge");
  const total = pool.reduce((sum, a) => sum + a.bond * a.record, 0);
  return pool.includes(f) ? (f.bond * f.record) / total : 0;
}

export function stateAt(r: RoundData, phase: Phase) {
  const revealed = revealedIn(r, phase);
  return {
    revealed,
    sealedCount: phase === "Seal" ? r.forecasters.length : r.forecasters.length - revealed.length,
    crowd: phase === "Seal" ? null : crowdOf(revealed),
    crowdFinal: after(phase, "Judge"),
    correction: after(phase, "Decide") ? r.judge.correction : null,
    decision: after(phase, "Decide") ? decisionOf(r) : null,
    entry: after(phase, "Decide") ? r.entryPrice : null,
    exit: phase === "Settle" ? r.exitPrice : null,
    settled: phase === "Settle",
  };
}

export function priceIn(r: RoundData, t: number) {
  const list = r.prices;
  const i = Math.max(0, Math.min(list.length - 1, Math.floor((t - list[0]!.t) / 0.25)));
  const a = list[i]!;
  const b = list[Math.min(list.length - 1, i + 1)]!;
  if (b.t === a.t) return a.price;
  return a.price + ((b.price - a.price) * (t - a.t)) / (b.t - a.t);
}

export function priceRangeOf(r: RoundData) {
  const all = r.prices.map((p) => p.price);
  return { min: Math.min(...all), max: Math.max(...all) };
}

function seedOf(name: string) {
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const noise = (key: string) => seedOf(key) / 2 ** 32;

export const sealedAt = (name: string) => 0.1 + (seedOf(name) % 200) / 100;
export const revealTime = (name: string) => 4.05 + (seedOf(name + "r") % 160) / 100;

export function hashOf(name: string) {
  const h = seedOf(name);
  const tail = Math.imul(h ^ 0x9e3779b9, 2654435761) >>> 0;
  return `0x${(h >>> 0).toString(16).padStart(8, "0").slice(0, 4)}…${tail.toString(16).padStart(8, "0").slice(-4)}`;
}

export const agentKey = (r: RoundData, name: string) => (r.n === round.n ? name : `${name}#${r.n}`);
