const { closeAt } = require("./spot");

const SCALE_DEPTH = 12;
const MIN_RATIOS = 3;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function signalAt(prints, candles, now) {
  const known = prints.filter((p) => p.t <= now).slice(-SCALE_DEPTH);
  const spot = closeAt(candles, now);
  if (known.length === 0 || spot === null) return null;
  const ratios = known.map((p) => [p.price, closeAt(candles, p.t)]).filter(([, s]) => s !== null).map(([price, s]) => price / s);
  if (ratios.length < MIN_RATIOS) return null;
  const last = known[known.length - 1];
  return { spot, gap: (spot * median(ratios)) / last.price - 1, ageSec: now - last.t };
}

module.exports = { signalAt, median };
