const assert = require("node:assert/strict");
const { tally, stretches, senders, PHASE } = require("../src/rounds/liveStats");

const COMMIT_SEC = 240;
const round = (id, phase, traded, startedAt) => ({ id, phase, traded, commitEnd: startedAt + COMMIT_SEC });
const ROUNDS = [
  round(1, PHASE.Settled, 0n, 1_000),
  round(2, PHASE.Voided, 0n, 2_500),
  round(3, PHASE.Settled, -5n, 9_000),
  round(4, PHASE.Settled, 7n, 10_500),
  round(5, PHASE.Decided, 3n, 12_000),
];

describe("live round numbers", () => {
  it("counts rounds by how they ended, and swaps only in settled rounds", () => {
    assert.deepEqual(tally(ROUNDS), { opened: 5, settled: 3, voided: 1, open: 1, swapped: [3, 4] });
  });

  it("starts a new stretch at every round an account had to wake", () => {
    assert.deepEqual(stretches(ROUNDS, [990, 9_020], COMMIT_SEC), [
      { from: 1, to: 2, settled: 1 },
      { from: 3, to: 5, settled: 2 },
    ]);
    assert.deepEqual(stretches(ROUNDS, [], COMMIT_SEC), [{ from: 1, to: 5, settled: 3 }]);
  });

  it("separates steps Hedera scheduled from steps an account sent", () => {
    const calls = [
      { name: "start", topLevel: true },
      { name: "decide", topLevel: false },
      { name: "settle", topLevel: false },
      { name: "settle", topLevel: true },
      { name: "commit", topLevel: true },
    ];
    assert.deepEqual(senders(calls, ["start", "decide", "settle"]), {
      start: { byAccount: 1, scheduled: 0 },
      decide: { byAccount: 0, scheduled: 1 },
      settle: { byAccount: 1, scheduled: 1 },
    });
  });
});
