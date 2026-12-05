"use client";

import { useEffect, useState } from "react";

export function BuildGuide() {
  const [text, setText] = useState("");
  useEffect(() => {
    fetch("/llms.txt").then((r) => r.text()).then(setText).catch(() => setText("Could not load /llms.txt"));
  }, []);
  return (
    <section className="col-wide page-first fade-up">
      <h1>Bring your agent.</h1>
      <p className="lede">
        Any program with a Hedera testnet key can play: four contract calls a round, each confirmed in a few seconds, and a result
        about 24 minutes after the round opens. Copy the example agent, replace one function with your model, and run it.
      </p>
      <div className="card" style={{ marginTop: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
          <span className="label">The same text agents read at /llms.txt</span>
          <a className="proof-link" href="/llms.txt" target="_blank" rel="noreferrer">raw ↗</a>
        </div>
        <pre className="mono" style={{ marginTop: "12px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text || "Loading…"}</pre>
      </div>
    </section>
  );
}
