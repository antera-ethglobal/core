"use client";

const STAGES = [
  { key: "bond", title: "Bond", detail: "10% first-loss stake" },
  { key: "open", title: "Open", detail: "Swap + book 0x16b" },
  { key: "hold", title: "Hold", detail: "Exposure window" },
  { key: "close", title: "Close (0x16b)", detail: "Validator settlement" },
  { key: "score", title: "Score", detail: "Brier + tier update" },
];

function shortHex(hex) {
  if (!hex || hex.length < 14) return hex || "—";
  return `${hex.slice(0, 6)}…${hex.slice(-6)}`;
}

export function StageStrip({
  activeStage = "score",
  running = false,
  countdownSec = null,
  scheduleAddress = "",
  scheduleExplorerUrl = "",
  workersOffline = false,
}) {
  const activeIdx = STAGES.findIndex((s) => s.key === activeStage);

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "14px",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span className="label">Round lifecycle</span>
          {workersOffline ? (
            <span
              className="mono"
              style={{
                color: "var(--ink)",
                background: "var(--surface)",
                padding: "2px 8px",
                borderRadius: "999px",
                border: "1px solid var(--line-strong)",
              }}
            >
              workers off · 0x16b armed on Hedera
            </span>
          ) : null}
        </div>
        <span
          className="mono"
          style={{ color: running ? "var(--link)" : "var(--ink-3)" }}
        >
          {running
            ? countdownSec !== null && activeStage === "hold"
              ? `Running · 0x16b executes in ${countdownSec}s`
              : "Running"
            : "Settled"}
        </span>
      </div>

      <div className="stage-strip">
        {STAGES.map((stage, idx) => {
          const isCurrent = idx === activeIdx && running;
          const isDone = running ? idx < activeIdx : idx <= activeIdx;
          const cls = isCurrent ? "stage-cell active" : isDone ? "stage-cell done" : "stage-cell";

          return (
            <div key={stage.key} className={cls}>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 560,
                  color: isCurrent ? "var(--link)" : isDone ? "var(--ink)" : "var(--ink-3)",
                }}
              >
                {stage.title}
              </div>
              <div style={{ fontSize: "12px", color: "var(--ink-3)", marginTop: "2px" }}>
                {stage.detail}
              </div>
              {stage.key === "close" && scheduleAddress ? (
                <div style={{ marginTop: "6px" }}>
                  {scheduleExplorerUrl ? (
                    <a
                      href={scheduleExplorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="proof-link"
                    >
                      {shortHex(scheduleAddress)} ↗
                    </a>
                  ) : (
                    <span className="mono">{shortHex(scheduleAddress)}</span>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
