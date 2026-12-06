export const RULES = {
  commitSec: 240,
  revealSec: 180,
  blendSec: 120,
  judgeLeadSec: 60,
  horizonSec: 900,
  threshold: 0.55,
  sizeCap: 0.5,
  maxPosition: 20,
  minTrade: 1,
  firstLoss: 0.2,
  carry: 0.2,
  learning: 0.5,
  maxShift: 0.15,
  startRep: 0.5,
  floorRep: 0.1,
  ceilRep: 3,
  pruneBelow: 0.2,
  swapFee: 0.003,
};

export const brier = (p, up) => 1 - ((up ? 1 : 0) - p) ** 2;

export function crowdOf(forecasts) {
  const weight = forecasts.reduce((a, f) => a + f.bond * f.rep, 0);
  if (weight === 0) return 0.5;
  return forecasts.reduce((a, f) => a + f.bond * f.rep * f.prob, 0) / weight;
}

export function shift(crowd, opinion, rep, rules = RULES) {
  const gap = Math.min(Math.abs(opinion - crowd), rules.maxShift);
  const moved = (gap * rep) / (rep + rules.startRep);
  return opinion > crowd ? crowd + moved : crowd - moved;
}

export function viewOf(p, rules = RULES) {
  if (p >= rules.threshold) return "rise";
  if (p <= 1 - rules.threshold) return "fall";
  return "none";
}

export function targetShare(p, rules = RULES) {
  const view = viewOf(p, rules);
  if (view === "none") return 0.5;
  const conviction = Math.min(Math.abs(p - 0.5) * 2, rules.sizeCap);
  return view === "rise" ? 0.5 + conviction / 2 : 0.5 - conviction / 2;
}

export function averageScore(entries, up) {
  const bonds = entries.reduce((a, e) => a + e.bond, 0);
  return entries.reduce((a, e) => a + e.bond * brier(e.prob, up), 0) / bonds;
}

export function nextRep(rep, score, avg, rules = RULES) {
  const grown = rep + rep * rules.learning * (score - avg);
  return Math.min(rules.ceilRep, Math.max(rules.floorRep, grown));
}

export function payouts(entries, up, pnl, rules = RULES) {
  const bonds = entries.reduce((a, e) => a + e.bond, 0);
  const avg = averageScore(entries, up);
  const cover = pnl < 0 ? Math.min(-pnl, bonds * rules.firstLoss) : 0;
  const carry = pnl > 0 ? pnl * rules.carry : 0;
  return entries.map((e) => {
    const score = brier(e.prob, up);
    const gross = e.bond * (1 + score - avg) + (e.bond * carry) / bonds;
    return { ...e, score, paid: Math.max(0, gross - (e.bond * cover) / bonds), rep: nextRep(e.rep, score, avg, rules) };
  });
}
