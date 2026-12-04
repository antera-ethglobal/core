"use client";

import Link from "next/link";
import { explorer, short } from "../lib/chain";
import { Empty, fmt } from "./ui";

function outcome(r) {
  if (!r.settled) return { tag: "open", cls: "status-open", text: "in progress" };
  if (r.grossDelta >= 0) return { tag: "won", cls: "status-won", text: `+${fmt(r.grossDelta, 4)} HBAR` };
  if (r.vaultImpact < -1e-9) return { tag: "loss", cls: "status-slashed", text: `${fmt(r.grossDelta, 4)} HBAR` };
  return { tag: "slashed", cls: "status-slashed", text: `${fmt(r.grossDelta, 4)} HBAR` };
}

export function RoundList({ rounds, showAgent = true }) {
  if (!rounds || rounds.length === 0) return <Empty>No rounds yet.</Empty>;
  return (
    <div className="rounds">
      {rounds.map((r) => {
        const o = outcome(r);
        const vaultLoss = r.vaultImpact < -1e-9 ? Math.abs(r.vaultImpact) : 0;
        return (
          <div key={r.id} className="round-row">
            <span className={`status-tag ${o.cls}`}>{o.tag}</span>
            <span className="mono">#{r.id}</span>
            <div className="round-main">
              <div>
                {showAgent ? (
                  <Link href={`/agent/?a=${r.agent}`} className="ink" style={{ fontWeight: 540 }}>
                    {r.agentName}
                  </Link>
                ) : null}
                {showAgent ? " · " : ""}
                {fmt(r.capitalAllocated)} HBAR backed by a {fmt(r.bondLocked)} HBAR bond · {Math.round(r.confidenceBps / 100)}% sure
              </div>
              <div className="mono">
                {r.settled ? (
                  <>
                    result {o.text} · bond paid {fmt(r.bondSlashed, 4)} ·{" "}
                    <span style={{ color: vaultLoss > 0 ? "var(--loss)" : undefined }}>vault paid {fmt(vaultLoss, 4)}</span>
                    {r.agentReward > 0 ? ` · agent earned ${fmt(r.agentReward, 4)}` : ""}
                  </>
                ) : (
                  "closing is booked on Hedera"
                )}
              </div>
            </div>
            <div className="round-proof">
              {r.openTxHash ? (
                <a className="proof-link" href={explorer("transaction", r.openTxHash)} target="_blank" rel="noreferrer">
                  open tx ↗
                </a>
              ) : null}
              {r.scheduleAddress && !/^0x0+$/.test(r.scheduleAddress) ? (
                <a className="proof-link" href={explorer("address", r.scheduleAddress)} target="_blank" rel="noreferrer">
                  0x16b {short(r.scheduleAddress, 4, 4)} ↗
                </a>
              ) : null}
              {r.hcsSequence ? <span className="mono">HCS #{r.hcsSequence}</span> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
