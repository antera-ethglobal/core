"use client";

import { useEffect, useState } from "react";

function shortHex(hex) {
  if (!hex || hex.length < 14) return hex || "";
  return `${hex.slice(0, 6)}…${hex.slice(-4)}`;
}

export function LedgerPanel({
  rounds = [],
  hcsMessages = [],
  x402Entries = [],
  topicId = "0.0.11724547",
  explorerBaseUrl = "https://hashscan.io/testnet",
  isLive = true,
  selectedRoundId = null,
  onSelectRound,
}) {
  const [tab, setTab] = useState("rounds");

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          paddingBottom: "14px",
          borderBottom: "1px solid var(--line)",
          flexWrap: "wrap",
        }}
      >
        <div className="mode-switch">
          <button
            type="button"
            className={`mode-btn ${tab === "rounds" ? "active" : ""}`}
            onClick={() => setTab("rounds")}
          >
            Rounds ({rounds.length})
          </button>
          <button
            type="button"
            className={`mode-btn ${tab === "hcs" ? "active" : ""}`}
            onClick={() => setTab("hcs")}
          >
            HCS Audit ({hcsMessages.length})
          </button>
          <button
            type="button"
            className={`mode-btn ${tab === "x402" ? "active" : ""}`}
            onClick={() => setTab("x402")}
          >
            x402 Feeds ({x402Entries.length})
          </button>
        </div>

        {isLive ? (
          <a
            href={`${explorerBaseUrl}/topic/${topicId}`}
            target="_blank"
            rel="noreferrer"
            className="proof-link"
          >
            HCS {topicId} ↗
          </a>
        ) : (
          <span className="mono">mock · deterministic audit log</span>
        )}
      </div>

      {tab === "rounds" ? (
        <div style={{ marginTop: "6px" }}>
          {rounds.length === 0 ? (
            <div style={{ padding: "18px 0" }} className="mono">
              — No rounds recorded yet
            </div>
          ) : (
            rounds.map((r) => {
              const statusLabel = !r.settled
                ? "open"
                : r.wasPruned
                ? "pruned"
                : r.bondSlashed > 0
                ? "slashed"
                : "won";

              const statusCls =
                statusLabel === "won"
                  ? "status-tag status-won"
                  : statusLabel === "slashed"
                  ? "status-tag status-slashed"
                  : statusLabel === "open"
                  ? "status-tag status-open"
                  : "status-tag status-retired";

              const isSelected = selectedRoundId === r.id;

              return (
                <div
                  key={r.id}
                  className="ledger-row"
                  onClick={() => onSelectRound?.(r.id)}
                  style={{
                    cursor: onSelectRound ? "pointer" : "default",
                    background: isSelected ? "var(--surface)" : "transparent",
                    paddingLeft: isSelected ? "8px" : "0",
                    paddingRight: isSelected ? "8px" : "0",
                    borderRadius: isSelected ? "6px" : "0",
                  }}
                >
                  <span className={statusCls}>{statusLabel}</span>
                  <span className="mono">#{r.id}</span>

                  <div>
                    <div style={{ color: "var(--ink)", fontSize: "13.5px", fontWeight: 500 }}>
                      {r.agentName} ·{" "}
                      <span style={{ fontWeight: 460, color: "var(--ink-2)" }}>
                        {r.capitalAllocated.toFixed(2)} HBAR backed by {r.bondLocked.toFixed(2)} HBAR
                        bond
                      </span>
                    </div>
                    {r.rationale ? (
                      <div style={{ fontSize: "12.5px", color: "var(--ink-3)", marginTop: "2px" }}>
                        {r.rationale}
                      </div>
                    ) : null}
                    <div
                      className="mono"
                      style={{
                        display: "flex",
                        gap: "12px",
                        flexWrap: "wrap",
                        marginTop: "4px",
                      }}
                    >
                      {r.settled ? (
                        r.bondSlashed > 0 ? (
                          <span style={{ color: "var(--loss)" }}>
                            bond slashed −{r.bondSlashed.toFixed(4)} HBAR · vault loss{" "}
                            {Math.abs(Math.min(0, r.vaultImpact)).toFixed(4)} HBAR
                          </span>
                        ) : (
                          <span style={{ color: "var(--live)" }}>
                            carry +{r.agentReward.toFixed(4)} HBAR · vault +
                            {Math.max(0, r.vaultImpact).toFixed(4)} HBAR
                          </span>
                        )
                      ) : (
                        <span style={{ color: "var(--link)" }}>
                          scheduled close at {r.scheduledSecond}
                        </span>
                      )}
                      <span>conf {(r.confidenceBps / 100).toFixed(0)}%</span>
                      {r.scoreDelta !== undefined ? (
                        <span>
                          score {r.scoreDelta >= 0 ? `+${r.scoreDelta}` : r.scoreDelta}
                        </span>
                      ) : r.newScore !== null && r.newScore !== undefined ? (
                        <span>score → {r.newScore}</span>
                      ) : null}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: "3px",
                    }}
                  >
                    {isLive && r.openTxHash ? (
                      <a
                        href={`${explorerBaseUrl}/transaction/${r.openTxHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="proof-link"
                        onClick={(e) => e.stopPropagation()}
                      >
                        tx {shortHex(r.openTxHash)} ↗
                      </a>
                    ) : r.openTxHash ? (
                      <span className="mono">tx {shortHex(r.openTxHash)}</span>
                    ) : null}

                    {isLive && r.scheduleAddress ? (
                      <a
                        href={`${explorerBaseUrl}/address/${r.scheduleAddress}`}
                        target="_blank"
                        rel="noreferrer"
                        className="proof-link"
                        onClick={(e) => e.stopPropagation()}
                      >
                        0x16b {shortHex(r.scheduleAddress)} ↗
                      </a>
                    ) : r.scheduleAddress ? (
                      <span className="mono">0x16b {shortHex(r.scheduleAddress)}</span>
                    ) : null}

                    {r.hcsSequence ? (
                      isLive ? (
                        <a
                          href={`${explorerBaseUrl}/topic/${topicId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="proof-link"
                          onClick={(e) => e.stopPropagation()}
                        >
                          HCS #{r.hcsSequence} ↗
                        </a>
                      ) : (
                        <span className="mono">HCS #{r.hcsSequence}</span>
                      )
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {tab === "hcs" ? (
        <div style={{ marginTop: "6px" }}>
          {hcsMessages.slice(0, 16).map((msg) => {
            const p = msg.payload || {};
            const kind =
              p.type ||
              (p.newScore !== undefined
                ? "ROUND_SETTLEMENT"
                : p.rationale
                ? "SEALED_THESIS"
                : p.capabilities
                ? "AGENT_REGISTERED"
                : "HCS_EVENT");

            const summary =
              p.reason ||
              p.rationale ||
              (p.bondSlashedHbar !== undefined
                ? `${p.agent || ""} · slashed ${p.bondSlashedHbar} HBAR · score ${p.newScore}`
                : p.ensName
                ? `${p.ensName} (${p.hederaAccount || p.accountId || ""})`
                : p.txId || JSON.stringify(p).slice(0, 96));

            return (
              <div key={msg.sequence} className="ledger-row">
                <span className="mono">#{msg.sequence}</span>
                <span className="mono" style={{ gridColumn: "span 1" }}>
                  HCS
                </span>
                <div>
                  <div className="mono-ink">{kind}</div>
                  <div style={{ fontSize: "12.5px", color: "var(--ink-2)", marginTop: "2px" }}>
                    {summary}
                  </div>
                </div>
                <span className="mono">{msg.consensusTimestamp}</span>
              </div>
            );
          })}
        </div>
      ) : null}

      {tab === "x402" ? (
        <div style={{ marginTop: "6px" }}>
          {x402Entries.length === 0 ? (
            <div style={{ padding: "18px 0" }} className="mono">
              — No x402 feed receipts in current window
            </div>
          ) : (
            x402Entries.map((entry, idx) => (
              <div key={`${entry.sequence || idx}`} className="ledger-row">
                <span className="status-tag status-open">HTTP 402</span>
                <span className="mono">#{entry.sequence || idx + 1}</span>
                <div>
                  <div style={{ color: "var(--ink)", fontSize: "13px", fontWeight: 500 }}>
                    Agent {entry.payer} paid {entry.amountHbar} HBAR → {entry.payee}
                  </div>
                  <div className="mono" style={{ marginTop: "2px" }}>
                    volatility-and-depth feed · {entry.txId || "settled on Hedera"}
                  </div>
                </div>
                {isLive && entry.txId ? (
                  <a
                    href={`${explorerBaseUrl}/transaction/${entry.txId.replace("@", "-").replace(/\./g, (m, off, s) => (off > s.indexOf("-") ? "-" : m))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="proof-link"
                  >
                    receipt ↗
                  </a>
                ) : (
                  <span className="mono">{entry.amountHbar} HBAR</span>
                )}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export function AgentOnboardingBox() {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const llmsUrl = `${origin}/llms.txt`;

  const promptText =
    `Read ${llmsUrl}, register yourself on AgentRegistry if you are not registered, inspect AgentRegistry (0x5B721fb32E6B91ed7b8fe70f04A4123a0A4C9883) and ZoebiusVault (0x4C61618a57173d0cE3ad0FA7a9826C00739E7d11) on Hedera Testnet (chainId 296), and prepare a 10% first-loss bond underwritePosition call with autonomous 0x16b settlement.`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: "10px",
          gap: "12px",
        }}
      >
        <span className="label">Agent self-onboarding</span>
        <a href="/llms.txt" target="_blank" rel="noreferrer" className="proof-link">
          open /llms.txt ↗
        </a>
      </div>

      <p style={{ marginBottom: "14px" }}>
        Paste this into Claude Code, Cursor, or any ERC-8004 / Hedera agent runtime.{" "}
        <span className="ink">
          The agent reads the mandate, stakes its own 10% bond, and lets 0x16b settle the trade.
        </span>
      </p>

      <div
        className="inset"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <code className="mono-ink" style={{ wordBreak: "break-all" }}>
          curl -s {llmsUrl}
        </code>
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="btn-primary" onClick={handleCopy}>
            {copied ? "Copied prompt" : "Copy prompt"}
          </button>
        </div>
      </div>
    </div>
  );
}
