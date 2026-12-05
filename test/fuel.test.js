const assert = require("node:assert/strict");
const { callStats, perRound, roundsAffordable } = require("../src/rounds/fuel");

describe("fuel budget", () => {
  it("splits the cost of a round and counts affordable rounds", () => {
    const calls = [
      { name: "decide", gas: 2_000_000, fee: 400_000_000 },
      { name: "settle", gas: 300_000, fee: 100_000_000 },
      { name: "commit", gas: 100_000, fee: 50_000_000 },
    ];
    assert.deepEqual(perRound(callStats(calls), 1), { contract: 5, agents: 0.5 });
    assert.equal(roundsAffordable(5, 10, 5), 0);
    assert.equal(roundsAffordable(10, 10, 5), 1);
    assert.equal(roundsAffordable(22, 10, 5), 3);
  });
});
