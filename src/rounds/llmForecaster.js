const { clampBps } = require("./forecasters");
const { createLlmClient } = require("./llmClient");
const { marketLines } = require("./marketText");

function buildPrompt({ prices, horizonMin, lastConsensusBps, market }) {
  return [
    "You forecast whether the Chainlink HBAR/USD price will be higher at the end of the next round than now.",
    `Round length: about ${horizonMin} minutes after the decision.`,
    `Recent Chainlink HBAR/USD updates, oldest first: ${prices.map((p) => p.toFixed(6)).join(", ")}.`,
    lastConsensusBps ? `Last round the other agents' weighted consensus was ${(lastConsensusBps / 100).toFixed(1)}% up.` : "There is no past consensus yet.",
    ...marketLines(market),
    "You are scored with the Brier rule, so report your honest probability. Overconfidence loses money.",
    'Reply with JSON only: {"probabilityUp": number between 0.1 and 0.9, "reason": "one short sentence"}',
  ].join("\n");
}

function parseReply(json) {
  const p = Number(json.probabilityUp);
  if (!Number.isFinite(p)) throw new Error("no probabilityUp");
  return { probBps: clampBps(p * 10_000), rationale: String(json.reason || "").slice(0, 200) };
}

function createLlmForecaster(client = createLlmClient()) {
  return {
    available: client.available,
    model: client.model,
    async forecast(input) {
      return { ...parseReply(await client.ask(buildPrompt(input))), model: client.model };
    },
  };
}

module.exports = { createLlmForecaster, buildPrompt, parseReply };
