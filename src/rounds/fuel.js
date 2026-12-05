const TINY = 1e8;
const sum = (list) => list.reduce((a, b) => a + b, 0);

function callStats(calls) {
  const names = [...new Set(calls.map((c) => c.name))];
  return names.map((name) => {
    const own = calls.filter((c) => c.name === name);
    return {
      name,
      calls: own.length,
      meanGas: Math.round(sum(own.map((c) => c.gas)) / own.length),
      maxGas: Math.max(...own.map((c) => c.gas)),
      meanHbar: sum(own.map((c) => c.fee)) / own.length / TINY,
      totalHbar: sum(own.map((c) => c.fee)) / TINY,
    };
  });
}

function perRound(stats, decidedRounds) {
  const of = (names) => sum(stats.filter((s) => names.includes(s.name)).map((s) => s.totalHbar)) / decidedRounds;
  return { contract: of(["decide", "settle"]), agents: of(["commit", "reveal", "blend", "claim"]) };
}

function roundsAffordable(spare, floor, contractPerRound) {
  if (spare < floor) return 0;
  return Math.floor((spare - floor) / contractPerRound) + 1;
}

module.exports = { callStats, perRound, roundsAffordable };
