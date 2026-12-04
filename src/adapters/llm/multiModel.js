const { createDeterministicModel } = require("../memory");

function parseJsonBlock(text) {
  const cleaned = String(text || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  if (typeof parsed.shouldEnter !== "boolean") {
    throw new Error("Model output missing boolean shouldEnter");
  }
  return {
    shouldEnter: parsed.shouldEnter,
    capitalHbar: Number(parsed.capitalHbar || 0),
    confidenceBps: Math.min(9_500, Math.max(5_000, Number(parsed.confidenceBps || 7_000))),
    rationale: String(parsed.rationale || parsed.reason || "model_decision").slice(0, 220),
    reason: parsed.reason ? String(parsed.reason) : undefined,
  };
}

function buildPrompt({ agentStyle, market, intel, maxCapitalHbar }) {
  return [
    "You are an autonomous DeFi underwriting agent managing HBAR->SAUCE positions under a First-Loss Bond.",
    `Agent style: ${agentStyle}. Max allowed capital: ${maxCapitalHbar} HBAR.`,
    `Market snapshot: ${JSON.stringify(market)}.`,
    `Paid x402 feed: ${JSON.stringify(intel)}.`,
    "Return ONLY valid JSON: {\"shouldEnter\":boolean,\"capitalHbar\":number,\"confidenceBps\":number,\"rationale\":string}.",
  ].join("\n");
}

async function callGemini(apiKey, prompt, fetchImpl) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function callOpenAi(apiKey, prompt, fetchImpl) {
  const res = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

async function callAnthropic(apiKey, prompt, fetchImpl) {
  const res = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-3-5-haiku-latest",
      max_tokens: 300,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const data = await res.json();
  return data.content?.[0]?.text || "";
}

function createMultiModelAdapter({ env = process.env, fetchImpl = fetch } = {}) {
  const fallback = createDeterministicModel();

  async function decideTrade(context) {
    const deterministic = async () => ({ ...(await fallback.decideTrade(context)), source: "deterministic" });
    if (context.agentStyle === "reckless") {
      return deterministic();
    }

    const prompt = buildPrompt(context);
    try {
      if (env.GEMINI_API_KEY) {
        return { ...parseJsonBlock(await callGemini(env.GEMINI_API_KEY, prompt, fetchImpl)), source: "gemini" };
      }
      if (env.OPENAI_API_KEY) {
        return { ...parseJsonBlock(await callOpenAi(env.OPENAI_API_KEY, prompt, fetchImpl)), source: "openai" };
      }
      if (env.ANTHROPIC_API_KEY) {
        return { ...parseJsonBlock(await callAnthropic(env.ANTHROPIC_API_KEY, prompt, fetchImpl)), source: "anthropic" };
      }
    } catch {}

    return deterministic();
  }

  return {
    decideTrade,
  };
}

module.exports = {
  parseJsonBlock,
  createMultiModelAdapter,
};
