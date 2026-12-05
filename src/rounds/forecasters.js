const MIN_BPS = 1_000;
const MAX_BPS = 9_000;
const DEFAULTS = {
  trend: { span: 8, gain: 200_000 },
  meanrev: { span: 3, gain: 150_000 },
  vol: { span: 2, lean: 400, cap: 800 },
  echo: { gain: 2.6 },
};

const clampBps = (v) => Math.round(Math.min(MAX_BPS, Math.max(MIN_BPS, v)));
const pctText = (r) => `${(r * 100).toFixed(2)}%`;

function change(prices, span) {
  const window = prices.slice(-span);
  if (window.length < 2) return 0;
  return (window[window.length - 1] - window[0]) / window[0];
}

function volatility(prices) {
  const moves = prices.slice(1).map((p, i) => (p - prices[i]) / prices[i]);
  if (moves.length === 0) return 0;
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  return Math.sqrt(moves.reduce((a, m) => a + (m - mean) ** 2, 0) / moves.length);
}

function createTrend({ span, gain } = DEFAULTS.trend) {
  return function trend({ prices }) {
    const r = change(prices, span);
    return { probBps: clampBps(5_000 + r * gain), rationale: `last ${span} updates moved ${pctText(r)}; I follow the move` };
  };
}

function createMeanrev({ span, gain } = DEFAULTS.meanrev) {
  return function meanrev({ prices }) {
    const r = change(prices, span);
    return { probBps: clampBps(5_000 - r * gain), rationale: `last ${span} updates moved ${pctText(r)}; I bet it snaps back` };
  };
}

function createVol({ span, lean, cap } = DEFAULTS.vol) {
  return function vol({ prices }) {
    const sigma = volatility(prices);
    const tilt = Math.sign(change(prices, span)) * Math.min(cap, lean / (1 + sigma * 1_000));
    return { probBps: clampBps(5_000 + tilt), rationale: `volatility ${pctText(sigma)} per update; I stay near 50%` };
  };
}

function createEcho({ gain } = DEFAULTS.echo) {
  return function echo({ lastConsensusBps }) {
    if (!lastConsensusBps) return { probBps: 5_000, rationale: "no past consensus yet; I say 50%" };
    return {
      probBps: clampBps(5_000 + (lastConsensusBps - 5_000) * gain),
      rationale: `last round the group said ${(lastConsensusBps / 100).toFixed(0)}%; I repeat it louder`,
    };
  };
}

module.exports = {
  trend: createTrend(),
  meanrev: createMeanrev(),
  vol: createVol(),
  echo: createEcho(),
  clampBps,
  change,
  volatility,
};
module.exports.factories = { trend: createTrend, meanrev: createMeanrev, vol: createVol, echo: createEcho };
module.exports.DEFAULTS = DEFAULTS;
