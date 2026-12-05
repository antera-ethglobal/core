const { clampBps } = require("./forecasters");

const PROVIDERS = [
  {
    env: "ANTHROPIC_API_KEY",
    model: "claude-haiku-5-5",
    call: async (key, prompt) => {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 300, messages: [{ role: "user", content: prompt }] }),
      });
      if (!res.ok) throw new Error(`anthropic ${res.status}`);
      return (await res.json()).content?.[0]?.text || "";
    },
  },
  {
    env: "OPENAI_API_KEY",
    model: "gpt-4o-mini",
    call: async (key, prompt) => {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: "gpt-4o-mini", temperature: 0, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
      });
      if (!res.ok) throw new Error(`openai ${res.status}`);
      return (await res.json()).choices?.[0]?.message?.content || "";
    },
  },
  {
    env: "GEMINI_API_KEY",
    model: "gemini-2.5-flash",
    call: async (key, prompt) => {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
      });
      if (!res.ok) throw new Error(`gemini ${res.status}`);
      return (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text || "";
    },
  },
];

function buildPrompt({ prices, horizonMin, lastConsensusBps }) {
  return [
    "You forecast whether the Chainlink HBAR/USD price will be higher at the end of the next round than now.",
    `Round length: about ${horizonMin} minutes after the decision.`,
    `Recent Chainlink HBAR/USD updates, oldest first: ${prices.map((p) => p.toFixed(6)).join(", ")}.`,
    lastConsensusBps ? `Last round the other agents' weighted consensus was ${(lastConsensusBps / 100).toFixed(1)}% up.` : "There is no past consensus yet.",
    "You are scored with the Brier rule, so report your honest probability. Overconfidence loses money.",
    'Reply with JSON only: {"probabilityUp": number between 0.1 and 0.9, "reason": "one short sentence"}',
  ].join("\n");
}

function parseReply(text) {
  const json = JSON.parse(String(text).replace(/```json|```/gi, "").trim());
  const p = Number(json.probabilityUp);
  if (!Number.isFinite(p)) throw new Error("no probabilityUp");
  return { probBps: clampBps(p * 10_000), rationale: String(json.reason || "").slice(0, 200) };
}

function createLlmForecaster(env = process.env) {
  const provider = PROVIDERS.find((p) => env[p.env]);
  return {
    available: Boolean(provider),
    model: provider?.model || null,
    async forecast(input) {
      if (!provider) throw new Error("no LLM key in .env");
      return { ...parseReply(await provider.call(env[provider.env], buildPrompt(input))), model: provider.model };
    },
  };
}

module.exports = { createLlmForecaster, buildPrompt, parseReply };
