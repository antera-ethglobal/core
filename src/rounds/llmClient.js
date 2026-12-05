const PROVIDERS = [
  {
    env: "ANTHROPIC_API_KEY",
    model: "claude-haiku-5-5",
    call: async (key, prompt) => {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
      });
      if (!res.ok) throw new Error(`anthropic ${res.status}`);
      return (await res.json()).content?.find((c) => c.type === "text")?.text || "";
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

module.exports = { createLlmClient, parseJson };
