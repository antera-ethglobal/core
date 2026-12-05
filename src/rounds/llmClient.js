const TIMEOUT_MS = 20_000;
const ANTHROPIC_MODEL = "claude-opus-5-5";

async function postJson(label, url, headers, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${label} ${res.status}`);
  return res.json();
}

const PROVIDERS = [
  {
    env: "ANTHROPIC_API_KEY",
    model: ANTHROPIC_MODEL,
    call: async (key, prompt) => {
      const headers = { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-beta": "server-side-fallback-2026-07-01" };
      const body = { model: ANTHROPIC_MODEL, max_tokens: 4000, output_config: { effort: "medium" }, fallbacks: "default", messages: [{ role: "user", content: prompt }] };
      return (await postJson("anthropic", "https://api.anthropic.com/v1/messages", headers, body)).content?.find((c) => c.type === "text")?.text || "";
    },
  },
  {
    env: "OPENAI_API_KEY",
    model: "gpt-4o-mini",
    call: async (key, prompt) => {
      const body = { model: "gpt-4o-mini", temperature: 0, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] };
      return (await postJson("openai", "https://api.openai.com/v1/chat/completions", { authorization: `Bearer ${key}` }, body)).choices?.[0]?.message?.content || "";
    },
  },
  {
    env: "GEMINI_API_KEY",
    model: "gemini-2.5-flash",
    call: async (key, prompt) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`;
      const body = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } };
      return (await postJson("gemini", url, {}, body)).candidates?.[0]?.content?.parts?.[0]?.text || "";
    },
  },
];

function parseJson(text) {
  const s = String(text);
  return JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
}

function createLlmClient(env = process.env) {
  const provider = PROVIDERS.find((p) => env[p.env]);
  return {
    available: Boolean(provider),
    model: provider?.model || null,
    async ask(prompt) {
      if (!provider) throw new Error("no LLM key in .env");
      return parseJson(await provider.call(env[provider.env], prompt));
    },
  };
}

module.exports = { createLlmClient, parseJson, TIMEOUT_MS };
