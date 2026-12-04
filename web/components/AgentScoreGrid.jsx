"use client";

function shortAddr(addr) {
  if (!addr || addr.length < 12) return addr || "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function AgentScoreGrid({
  agents = [],
  explorerBaseUrl = "https://hashscan.io/testnet",
  isLive = true,
}) {
  if (!agents || agents.length === 0) {
    return (
      <div className="card">
        <span className="mono">— No registered agents loaded yet</span>
      </div>
    );
  }

  return (
    <div className="agents-grid">
      {agents.map((agent) => {
        const score = Math.max(0, Math.min(1000, Number(agent.score || 0)));
        const pct = (score / 1000) * 100;
        const pruned = Boolean(agent.pruned || score < 320);

        return (
          <div
            key={agent.address}
            className="card"
            style={{ opacity: pruned ? 0.68 : 1 }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: "10px",
              }}
            >
              <div>
                <div style={{ fontWeight: 560, color: "var(--ink)", fontSize: "13.5px" }}>
                  {agent.ensName || shortAddr(agent.address)}
                </div>
                <div className="mono" style={{ marginTop: "2px" }}>
                  {agent.uaid || shortAddr(agent.address)}
                </div>
              </div>
              {isLive ? (
                <a
                  href={`${explorerBaseUrl}/address/${agent.address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="proof-link"
                >
                  {shortAddr(agent.address)} ↗
                </a>
              ) : (
                <span className="mono">{shortAddr(agent.address)}</span>
              )}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                marginTop: "14px",
              }}
            >
              <div>
                <span className="hero-num">{score}</span>
                <span className="hero-unit">/ 1,000</span>
              </div>
              <div style={{ textAlign: "right" }}>
                {pruned ? (
                  <span className="status-tag status-slashed">PRUNED (&lt;320)</span>
                ) : (
                  <span className="mono-ink">
                    cap {Number(agent.maxCapitalHbar || 0).toFixed(0)} HBAR
                  </span>
                )}
                <div className="mono">
                  {agent.wins}W · {agent.losses}L
                </div>
              </div>
            </div>

            <div className="score-ruler" aria-label={`Score ${score} out of 1000`}>
              <div className="score-line" />
              <div
                className="score-fill"
                style={{
                  width: `${pct}%`,
                  background: pruned ? "var(--loss)" : "var(--ink)",
                }}
              />
              <div
                className={`score-notch ${score >= 320 && !pruned ? "passed" : ""}`}
                style={{ left: "32%" }}
                title="320: Prune threshold"
              />
              <div
                className={`score-notch ${score >= 600 && !pruned ? "passed" : ""}`}
                style={{ left: "60%" }}
                title="600: 12 HBAR tier"
              />
              <div
                className={`score-notch ${score >= 800 && !pruned ? "passed" : ""}`}
                style={{ left: "80%" }}
                title="800: 25 HBAR tier"
              />
            </div>

            <div
              className="mono"
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "10.5px",
                marginTop: "2px",
              }}
            >
              <span>0</span>
              <span style={{ color: pruned ? "var(--loss)" : "var(--ink-3)" }}>320 prune</span>
              <span style={{ color: score >= 600 && !pruned ? "var(--live)" : "var(--ink-3)" }}>
                600 (12H)
              </span>
              <span style={{ color: score >= 800 && !pruned ? "var(--live)" : "var(--ink-3)" }}>
                800 (25H)
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
