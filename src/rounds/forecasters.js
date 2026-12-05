const MIN_BPS = 1_000;
const MAX_BPS = 9_000;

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

function trend({ prices }) {
  const r = change(prices, 8);
  return { probBps: clampBps(5_000 + r * 200_000), rationale: `last 8 updates moved ${pctText(r)}; I follow the move` };
}

function meanrev({ prices }) {
  const r = change(prices, 3);
  return { probBps: clampBps(5_000 - r * 150_000), rationale: `last 3 updates moved ${pctText(r)}; I bet it snaps back` };
}

function vol({ prices }) {
  const sigma = volatility(prices);
  const lean = Math.sign(change(prices, 2)) * Math.min(800, 400 / (1 + sigma * 1_000));
  return { probBps: clampBps(5_000 + lean), rationale: `volatility ${pctText(sigma)} per update; I stay near 50%` };
}

function echo({ lastConsensusBps }) {
  if (!lastConsensusBps) return { probBps: 5_000, rationale: "no past consensus yet; I say 50%" };
  return {
    probBps: clampBps(5_000 + (lastConsensusBps - 5_000) * 2.6),
    rationale: `last round the group said ${(lastConsensusBps / 100).toFixed(0)}%; I repeat it louder`,
  };
}

module.exports = { trend, meanrev, vol, echo, clampBps, change, volatility };
