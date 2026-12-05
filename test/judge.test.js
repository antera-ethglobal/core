const assert = require("node:assert/strict");
const { isJudgeTime, canStillSend, LEAD_SEC, WINDOW_SEC } = require("../src/rounds/judgeWindow");
const { buildTable } = require("../src/rounds/aggregator");
const { TIMEOUT_MS } = require("../src/rounds/llmClient");
const { replay } = require("../src/rounds/replay");

const LOOP_TURN_SEC = 25;
const SETTLED = 3;
const VOIDED = 4;

function fakeRounds() {
  const rounds = {
    3: { phase: 1, agents: ["0xa", "0xb", "0xj", "0xc"] },
    2: { phase: SETTLED, up: true },
    1: { phase: VOIDED, up: false },
  };
  const entries = {
    "3:0xa": { revealed: true, probBps: 6_000n, bond: 200_000_000n },
    "3:0xb": { revealed: false, probBps: 0n, bond: 100_000_000n },
    "3:0xc": { revealed: true, probBps: 4_000n, bond: 100_000_000n },
    "2:0xa": { revealed: true, probBps: 7_000n, bond: 100_000_000n },
    "1:0xc": { revealed: true, probBps: 9_000n, bond: 100_000_000n },
  };
  const reputation = { "0xa": 8_000n, "0xc": 5_000n };
  return {
    getRound: async (id) => rounds[id],
    entryOf: async (id, address) => entries[`${id}:${address}`] || { revealed: false, probBps: 0n, bond: 0n },
    agents: async (address) => ({ reputation: reputation[address] }),
  };
}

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

  it("refuses to send once too little time is left before decide", () => {
    assert.equal(canStillSend(1_111, 1_120), true);
    assert.equal(canStillSend(1_112, 1_120), false);
  });

  it("gives the model less time than the window, with room for one turn of the loop", () => {
    assert.ok(TIMEOUT_MS / 1_000 + LOOP_TURN_SEC < WINDOW_SEC);
  });

  it("acts at the same moment in the simulation as live", () => {
    assert.equal(rules.judgeLeadSec, LEAD_SEC);
  });

  it("builds its table from revealed agents only, with each one's record over settled rounds", async () => {
    const names = { "0xa": "zed", "0xc": "amy" };
    const rows = await buildTable(fakeRounds(), 3n, (address) => names[address], "0xJ");
    assert.deepEqual(rows, [
      { agent: "amy", saysUpPct: 40, bondHbar: 1, reputation: 0.5, pastRounds: 0, pastBrier: null },
      { agent: "zed", saysUpPct: 60, bondHbar: 2, reputation: 0.8, pastRounds: 1, pastBrier: 0.91 },
    ]);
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

describe("judge reason", () => {
  const { parseReply } = require("../src/rounds/aggregator");

  it("keeps a long reason up to the last whole word", () => {
    const { reason } = parseReply({ probabilityUp: 0.5, reason: "word ".repeat(100) }, []);
    assert.ok(reason.length <= 320);
    assert.ok(reason.endsWith("word"));
  });
});
