const assert = require("node:assert/strict");
const { isJudgeTime } = require("../src/rounds/judgeWindow");
const { replay } = require("../src/rounds/replay");

describe("judge", () => {
  let rules;
  before(async () => {
    const web = await import("../web/lib/rules.js");
    rules = { ...web, ...web.RULES };
  });

  it("waits until late in the window and stops before decide", () => {
    assert.equal(isJudgeTime(1_010, 1_000, 1_120), false);
    assert.equal(isJudgeTime(1_060, 1_000, 1_120), true);
    assert.equal(isJudgeTime(1_112, 1_000, 1_120), false);
  });

  it("moves the crowd by the capped, reputation-scaled amount", () => {
    const candles = Array.from({ length: 2_000 }, (_, i) => ({ t: i * 60, close: 1 }));
    const prints = Array.from({ length: 100 }, (_, i) => ({ t: i * 700, price: 2 + i * 0.001 }));
    const fixed = (name, probBps) => ({ name, bondHbar: 1, forecast: () => ({ probBps }) });
    const [first] = replay({ prints, candles, rules, agents: [fixed("even", 5_000)], judge: fixed("judge", 9_000) });
    assert.equal(first.scores.crowd, 0.75);
    assert.ok(Math.abs(first.scores.final - (1 - (1 - 0.575) ** 2)) < 1e-9);
  });
});
