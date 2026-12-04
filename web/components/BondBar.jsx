"use client";

export function BondBar({
  capitalHbar = 10,
  bondHbar = 1,
  bondSlashedHbar = 0,
  agentRewardHbar = 0,
  vaultOverflowLossHbar = 0,
  settled = true,
  roundLabel = "",
  proofUrl = "",
  proofText = "",
}) {
  const safeCapital = Math.max(0.0001, Number(capitalHbar || 0));
  const safeBond = Math.max(0, Number(bondHbar || 0));
  const totalPool = safeCapital + safeBond;

  const slashed = Math.min(safeBond, Math.max(0, Number(bondSlashedHbar || 0)));
  const intactBond = Math.max(0, safeBond - slashed);
  const vaultOverflow = Math.min(safeCapital, Math.max(0, Number(vaultOverflowLossHbar || 0)));
  const intactVault = Math.max(0, safeCapital - vaultOverflow);

  const slashedPct = (slashed / totalPool) * 100;
  const intactBondPct = (intactBond / totalPool) * 100;
  const overflowPct = (vaultOverflow / totalPool) * 100;
  const intactVaultPct = (intactVault / totalPool) * 100;

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: "12px",
          marginBottom: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }}>
          <span className="label">First-loss bond bar</span>
          {roundLabel ? <span className="mono">{roundLabel}</span> : null}
        </div>
        {proofUrl && proofText ? (
          <a
            href={proofUrl}
            target="_blank"
            rel="noreferrer"
            className="proof-link"
          >
            {proofText} ↗
          </a>
        ) : (
          <span className="mono">1:10 ratio · bond absorbs first</span>
        )}
      </div>

      <div className="bond-bar-track" role="img" aria-label="Proportional first-loss bond bar">
        {slashedPct > 0 ? (
          <div
            className="bond-seg"
            style={{ width: `${slashedPct}%`, background: "var(--loss)" }}
            title={`Bond burned: ${slashed.toFixed(4)} HBAR`}
          />
        ) : null}
        {intactBondPct > 0 ? (
          <div
            className="bond-seg"
            style={{ width: `${intactBondPct}%`, background: "var(--ink)" }}
            title={`Agent bond intact: ${intactBond.toFixed(4)} HBAR`}
          />
        ) : null}
        {overflowPct > 0 ? (
          <div
            className="bond-seg"
            style={{
              width: `${overflowPct}%`,
              background: "rgba(229, 72, 77, 0.35)",
              borderLeft: "1px solid var(--bg)",
            }}
            title={`Tail overflow to vault: ${vaultOverflow.toFixed(4)} HBAR`}
          />
        ) : null}
        <div
          className="bond-seg"
          style={{
            width: `${intactVaultPct}%`,
            background: "var(--surface-strong)",
            borderLeft: "1px solid var(--bg)",
          }}
          title={`Vault principal protected: ${intactVault.toFixed(4)} HBAR`}
        />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginTop: "12px",
          gap: "12px",
          flexWrap: "wrap",
          fontSize: "12.5px",
        }}
      >
        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
          <span>
            <span
              style={{
                display: "inline-block",
                width: "8px",
                height: "8px",
                borderRadius: "2px",
                background: "var(--ink)",
                marginRight: "6px",
              }}
            />
            Agent bond <span className="ink">{safeBond.toFixed(2)} HBAR</span>
          </span>
          {slashed > 0 ? (
            <span style={{ color: "var(--loss)" }}>
              burned from left −{slashed.toFixed(4)} HBAR
            </span>
          ) : null}
          {settled && agentRewardHbar > 0 ? (
            <span style={{ color: "var(--live)" }}>
              +20% carry +{Number(agentRewardHbar).toFixed(4)} HBAR
            </span>
          ) : null}
        </div>

        <div>
          <span
            style={{
              display: "inline-block",
              width: "8px",
              height: "8px",
              borderRadius: "2px",
              background: "var(--surface-strong)",
              border: "1px solid var(--line-strong)",
              marginRight: "6px",
            }}
          />
          Vault stake{" "}
          <span className="ink">
            {intactVault.toFixed(2)} / {safeCapital.toFixed(2)} HBAR
          </span>
          {vaultOverflow > 0 ? (
            <span style={{ color: "var(--loss)", marginLeft: "6px" }}>
              (−{vaultOverflow.toFixed(2)} tail)
            </span>
          ) : (
            <span className="muted" style={{ marginLeft: "6px" }}>
              untouched
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
