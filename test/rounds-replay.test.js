const assert = require("node:assert/strict");
const { closeAt, fetchCandles } = require("../src/rounds/spot");
const { signalAt } = require("../src/rounds/signal");
const { createBasis } = require("../src/rounds/basis");
const { replay } = require("../src/rounds/replay");

const candles = Array.from({ length: 2_000 }, (_, i) => ({ t: i * 60, close: 1 }));
const prints = Array.from({ length: 100 }, (_, i) => ({ t: i * 700, price: 2 + (i % 2) * 0.01 }));

describe("rounds replay", () => {
  let rules;
  before(async () => {
    const web = await import("../web/lib/rules.js");
    rules = { ...web, ...web.RULES };
  });

  it("uses only the last closed candle", () => {
    const rows = [{ t: 60, close: 1 }, { t: 120, close: 2 }];
    assert.equal(closeAt(rows, 119), 1);
    assert.equal(closeAt(rows, 120), 2);
    assert.equal(closeAt(rows, 59), null);
    assert.equal(closeAt(rows, 1_000), null);
  });

  it("falls back to the second price source", async () => {
    const broken = { name: "a", page: async () => { throw new Error("down"); } };
    const working = { name: "b", page: async () => [{ t: 60, close: 1 }] };
    assert.equal((await fetchCandles(0, 60, [broken, working])).source, "b");
  });

  it("measures the gap between the live price and the oracle", () => {
    const flat = [0, 600, 1_200, 1_800].map((t) => ({ t: t + 60, price: 2 }));
    const moved = candles.map((c) => ({ t: c.t, close: c.t > 1_900 ? 1.01 : 1 }));
    assert.ok(Math.abs(signalAt(flat, moved, 2_400).gap - 0.01) < 1e-9);
  });

  it("basis leans with the gap and sits out without market data", () => {
    const basis = createBasis({ k: 25, deadband: 0.001 });
    assert.equal(basis({ market: null }), null);
    assert.equal(basis({ market: { gap: 0.0005, ageSec: 60 } }).probBps, 5_000);
    assert.equal(basis({ market: { gap: 0.004, ageSec: 60 } }).probBps, 6_000);
    assert.equal(basis({ market: { gap: -0.004, ageSec: 60 } }).probBps, 4_000);
  });

  it("never shows a forecaster a print from the future", () => {
    let leaks = 0;
    const spy = (context) => {
      const known = context.prices.length;
      if (context.market && context.market.ageSec < 0) leaks++;
      return known ? { probBps: 5_000 } : null;
    };
    const rows = replay({ prints, candles, agents: [{ name: "spy", bondHbar: 1, forecast: spy }], rules });
    assert.equal(leaks, 0);
    assert.ok(rows.length > 10);
    assert.equal(rows.every((r) => r.scores.crowd === 0.75), true);
  });

  it("keeps scoring a pruned agent but removes it from the crowd", () => {
    const fixed = (probBps) => () => ({ probBps });
    const rising = prints.map((p, i) => ({ t: p.t, price: 2 + i * 0.001 }));
    const rows = replay({ prints: rising, candles, rules, agents: [{ name: "wrong", bondHbar: 1, forecast: fixed(1_000) }, { name: "even", bondHbar: 1, forecast: fixed(5_000) }] });
    const pruned = rows.filter((r) => r.reputation.wrong < rules.pruneBelow);
    assert.equal(rows.every((r) => r.scores.wrong !== undefined), true);
    assert.ok(pruned.length > 1);
    assert.equal(pruned.at(-1).scores.crowd, 0.75);
  });
});
