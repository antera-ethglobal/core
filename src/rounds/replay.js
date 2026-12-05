const { signalAt } = require("./signal");

const TIMING = { forecastDelay: 15, commitSec: 240, revealSec: 180, blendSec: 120, horizonSec: 900, retrySec: 600, maxWaitSec: 3600 };
const PRICE_DEPTH = 12;

function indexAt(prints, time) {
  let low = 0;
  let high = prints.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (prints[mid].t <= time) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

function settleOf(prints, entry, decideAt, timing) {
  const first = decideAt + timing.horizonSec;
  for (let at = first; ; at += timing.retrySec) {
    const latest = prints[indexAt(prints, at)];
    if (latest.t > entry.t) return { at, exit: latest };
    if (at >= first + timing.maxWaitSec) return { at, exit: null };
  }
}

function* roundsOf(prints, timing) {
  const end = prints[prints.length - 1].t;
  const longest = timing.commitSec + timing.revealSec + timing.blendSec + timing.horizonSec + timing.maxWaitSec + timing.retrySec;
  let start = prints[PRICE_DEPTH - 1].t;
  while (start + longest <= end) {
    const decideAt = start + timing.commitSec + timing.revealSec + timing.blendSec;
    const entry = prints[indexAt(prints, decideAt)];
    const { at, exit } = settleOf(prints, entry, decideAt, timing);
    yield { forecastAt: start + timing.forecastDelay, judgeAt: start + timing.commitSec + timing.revealSec, entry, exit };
    start = at;
  }
}

function contextAt(prints, candles, time, lastConsensusBps) {
  const last = indexAt(prints, time);
  const recent = prints.slice(Math.max(0, last - PRICE_DEPTH + 1), last + 1);
  return { prices: recent.map((p) => p.price), market: signalAt(recent, candles, time), lastConsensusBps };
}

function replay({ prints, candles, agents, probes = {}, rules, timing = TIMING }) {
  const rep = Object.fromEntries(agents.map((a) => [a.name, rules.startRep]));
  const rows = [];
  let lastConsensusBps = 0;
  for (const round of roundsOf(prints, timing)) {
    if (!round.exit) continue;
    const up = round.exit.price > round.entry.price;
    const context = contextAt(prints, candles, round.forecastAt, lastConsensusBps);
    const forecasts = agents
      .map((a) => ({ name: a.name, bond: a.bondHbar, rep: rep[a.name], result: a.forecast(context) }))
      .filter((e) => e.result)
      .map((e) => ({ ...e, prob: e.result.probBps / 10_000 }));
    const entries = forecasts.filter((e) => e.rep >= rules.pruneBelow);
    if (entries.length === 0) continue;
    const crowd = rules.crowdOf(entries);
    const average = rules.averageScore(entries, up);
    for (const e of entries) rep[e.name] = rules.nextRep(e.rep, rules.brier(e.prob, up), average);
    lastConsensusBps = Math.round(crowd * 10_000);
    const late = contextAt(prints, candles, round.judgeAt, lastConsensusBps);
    const scores = Object.fromEntries(forecasts.map((e) => [e.name, rules.brier(e.prob, up)]));
    for (const [name, probe] of Object.entries(probes)) {
      const result = probe(late);
      if (result) scores[name] = rules.brier(result.probBps / 10_000, up);
    }
    scores.crowd = rules.brier(crowd, up);
    rows.push({ t: round.forecastAt, up, scores, reputation: { ...rep } });
  }
  return rows;
}

function summarize(rows) {
  const meanOf = (list, key) => {
    const values = list.map((r) => r.scores[key]).filter((v) => v !== undefined);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const half = Math.floor(rows.length / 2);
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.scores)))];
  return Object.fromEntries(keys.map((key) => [key, { all: meanOf(rows, key), first: meanOf(rows.slice(0, half), key), second: meanOf(rows.slice(half), key) }]));
}

module.exports = { replay, summarize, roundsOf, TIMING };
