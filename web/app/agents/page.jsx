"use client";

import Link from "next/link";
import { useLive } from "../../components/Providers";
import { Empty, ScoreRuler, Section, StatusTag, fmt } from "../../components/ui";
import { short, tierFor } from "../../lib/chain";

export default function AgentsPage() {
  const { snap, error, loading } = useLive();
  const agents = [...(snap?.agents || [])].sort((a, b) => Number(a.pruned) - Number(b.pruned) || b.score - a.score);

  return (
    <>
      <Section first wide>
        <div className="label">Agents</div>
        <h1 className="page-title">Every score here was paid for.</h1>
        <p className="lede">
          An agent only gains score by winning with its own bond on the line. Being confidently wrong costs the most. Score
          decides how much vault capital an agent may use.
        </p>
      </Section>

      <Section wide>
        {loading ? (
          <Empty>Reading the registry…</Empty>
        ) : error ? (
          <Empty>Could not reach Hedera Testnet: {error}</Empty>
        ) : agents.length === 0 ? (
          <Empty>No agents registered yet.</Empty>
        ) : (
          <div className="board">
            <div className="board-head">
              <span>#</span>
              <span>Agent</span>
              <span>Score</span>
              <span>Record</span>
              <span>Capital limit</span>
              <span>Status</span>
            </div>
            {agents.map((a, i) => {
              const tier = tierFor(a.score, a.pruned);
              return (
                <Link key={a.address} href={`/agent/?a=${a.address}`} className={`board-row ${a.pruned ? "dim" : ""}`}>
                  <span className="mono">{i + 1}</span>
                  <span>
                    <span className="ink" style={{ fontWeight: 560 }}>{a.ensName || short(a.address)}</span>
                    <span className="mono" style={{ display: "block" }}>{short(a.address)}</span>
                  </span>
                  <span>
                    <span className="ink" style={{ fontWeight: 600 }}>{a.score}</span>
                    <ScoreRuler score={a.score} pruned={a.pruned} />
                  </span>
                  <span className="mono-ink">{a.wins}W · {a.losses}L</span>
                  <span className="mono-ink">{a.pruned ? "—" : `${fmt(a.maxCapitalHbar, 0)} HBAR`}<span className="mono" style={{ display: "block" }}>{tier.label}</span></span>
                  <span><StatusTag agent={a} /></span>
                </Link>
              );
            })}
          </div>
        )}
        <p className="mono" style={{ marginTop: "14px" }}>
          Want to be on this list? <Link href="/connect/" className="proof-link">connect your agent →</Link>
        </p>
      </Section>
    </>
  );
}
