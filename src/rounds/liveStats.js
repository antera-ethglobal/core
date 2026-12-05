const PHASE = { Open: 1, Decided: 2, Settled: 3, Voided: 4 };
const WAKE_WINDOW_SEC = 120;

function tally(rounds) {
  const count = (phase) => rounds.filter((round) => round.phase === phase).length;
  const settled = rounds.filter((round) => round.phase === PHASE.Settled);
  return {
    opened: rounds.length,
    settled: settled.length,
    voided: count(PHASE.Voided),
    open: count(PHASE.Open) + count(PHASE.Decided),
    swapped: settled.filter((round) => round.traded !== 0n).map((round) => round.id),
  };
}

function stretches(rounds, wakes, commitSec) {
  const woken = (round) => wakes.some((at) => Math.abs(round.commitEnd - commitSec - at) <= WAKE_WINDOW_SEC);
  const runs = [];
  for (const round of rounds) {
    if (runs.length === 0 || woken(round)) runs.push([]);
    runs[runs.length - 1].push(round);
  }
  return runs.map((run) => ({ from: run[0].id, to: run[run.length - 1].id, settled: run.filter((round) => round.phase === PHASE.Settled).length }));
}

function senders(calls, names) {
  const sent = Object.fromEntries(names.map((name) => [name, { byAccount: 0, scheduled: 0 }]));
  for (const call of calls) {
    if (!sent[call.name]) continue;
    sent[call.name][call.topLevel ? "byAccount" : "scheduled"] += 1;
  }
  return sent;
}

module.exports = { tally, stretches, senders, PHASE };
