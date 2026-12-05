const crypto = require("node:crypto");
const { factories, DEFAULTS } = require("./forecasters");
const { createBasis, PARAMS } = require("./basis");

const SPREAD = 0.3;
const WHOLE = new Set(["span"]);
const WHOLE_MIN = 2;
const WHOLE_MAX = 12;

const unit = (seed, key) => crypto.createHash("sha256").update(`${seed}:${key}`).digest().readUInt32BE(0) / 2 ** 32;
const tidy = (value) => Number(value.toPrecision(4));
const bounded = (value) => Math.min(WHOLE_MAX, Math.max(WHOLE_MIN, Math.round(value)));

function clean(key, value, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return fallback;
  return WHOLE.has(key) ? bounded(value) : value;
}

function paramsOf(defaults, given) {
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, clean(key, given?.[key], fallback)]));
}

function stepped(value, factor) {
  const scaled = bounded(value * factor);
  if (scaled !== value) return scaled;
  const nudged = bounded(value + (factor >= 1 ? 1 : -1));
  return nudged !== value ? nudged : bounded(value + 1);
}

function mutate(defaults, given, seed) {
  const from = paramsOf(defaults, given);
  const params = {};
  const mutation = {};
  for (const key of Object.keys(defaults)) {
    const factor = 1 + SPREAD * (2 * unit(seed, key) - 1);
    params[key] = WHOLE.has(key) ? stepped(from[key], factor) : tidy(from[key] * factor);
    if (params[key] !== from[key]) mutation[key] = { from: from[key], to: params[key] };
  }
  return { params, mutation };
}

const strategy = (defaults, create) => ({
  defaults,
  params: (given) => paramsOf(defaults, given),
  make: (given) => create(paramsOf(defaults, given)),
  mutate: (given, seed) => mutate(defaults, given, seed),
});

const STRATEGIES = {
  trend: strategy(DEFAULTS.trend, factories.trend),
  meanrev: strategy(DEFAULTS.meanrev, factories.meanrev),
  vol: strategy(DEFAULTS.vol, factories.vol),
  echo: strategy(DEFAULTS.echo, factories.echo),
  basis: strategy(PARAMS, createBasis),
};

const strategyOf = (key) => (typeof key === "string" && Object.hasOwn(STRATEGIES, key) ? STRATEGIES[key] : null);

module.exports = { STRATEGIES, strategyOf, SPREAD };
