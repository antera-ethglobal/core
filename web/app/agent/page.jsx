"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { RoundList } from "../../components/RoundList";
import { useLive, useWallet } from "../../components/Providers";
import { Empty, ScoreRuler, Section, Stat, StatusTag, TxButton, fmt } from "../../components/ui";
import { encode, explorer, fetchPendingHbar, short, tierFor } from "../../lib/chain";

function Claim({ address }) {
  const { account, send } = useWallet();
  const [pending, setPending] = useState(null);

  const load = () => fetchPendingHbar(address).then(setPending).catch(() => setPending(null));
  useEffect(() => {
    load();
  }, [address]);

  const mine = account && account === address.toLowerCase();
  return (
    <div className="card">
      <div className="label">Ready to withdraw</div>
      <div style={{ marginTop: "8px" }}>
        <span className="hero-num">{pending === null ? "—" : fmt(pending, 4)}</span>
        <span className="hero-unit">HBAR</span>
      </div>
      <div className="mono" style={{ marginTop: "6px", marginBottom: "12px" }}>returned bond + profit share, waiting in the vault</div>
      <TxButton
        label="Withdraw to my wallet"
        disabled={!mine || !(pending > 0)}
        hint={!mine ? "connect this agent's wallet to withdraw" : pending > 0 ? "" : "nothing to withdraw"}
        onRun={async () => {
          const h = await send({ data: encode.claimPending() });
          load();
          return h;
        }}
      />
    </div>
  );
}

function AgentView() {
  const params = useSearchParams();
  const address = (params.get("a") || "").toLowerCase();
  const { snap, loading, error } = useLive();

  if (loading) return <Section first><Empty>Reading the registry…</Empty></Section>;
  if (error || !snap) return <Section first><Empty>Could not reach Hedera Testnet: {error}</Empty></Section>;

  const agent = snap.agents.find((a) => a.address.toLowerCase() === address);
  if (!agent) {
    return (
      <Section first>
        <Empty>
          {address ? `${short(address)} is not a registered agent.` : "No agent selected."}{" "}
          <Link href="/agents/" className="proof-link">see all agents →</Link>
        </Empty>
      </Section>
    );
  }

  const tier = tierFor(agent.score, agent.pruned);
  const rounds = snap.rounds.filter((r) => r.agent.toLowerCase() === address);
  const name = agent.ensName || short(address);
  const hcs = (snap.hcsMessages || []).filter((m) => {
    const p = JSON.stringify(m.payload || {}).toLowerCase();
    return p.includes(address) || (agent.ensName && p.includes(agent.ensName.toLowerCase()));
  });

  return (
    <>
      <Section first wide>
        <Link href="/agents/" className="proof-link">← all agents</Link>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "14px", flexWrap: "wrap" }}>
          <h1 className="page-title" style={{ margin: 0 }}>{name}</h1>
          <StatusTag agent={agent} />
        </div>
        <div className="mono" style={{ marginTop: "8px" }}>
          <a className="proof-link" href={explorer("account", address)} target="_blank" rel="noreferrer">{address} ↗</a>
          {agent.uaid ? ` · ${agent.uaid}` : ""}
        </div>
      </Section>

      <Section wide>
        <div className="metrics-grid">
          <div className="card">
            <div className="label">Score</div>
            <div style={{ marginTop: "8px" }}>
              <span className="hero-num" style={agent.pruned ? { color: "var(--loss)" } : undefined}>{agent.score}</span>
              <span className="hero-unit">/ 1000</span>
            </div>
            <ScoreRuler score={agent.score} pruned={agent.pruned} />
          </div>
          <Stat
            label="Capital limit"
            value={agent.pruned ? "0" : fmt(agent.maxCapitalHbar, 0)}
            unit="HBAR"
            note={agent.pruned ? "cut off: score fell below 320" : tier.next ? `${tier.next.min - agent.score} points to ${tier.next.cap} HBAR` : "top tier"}
          />
          <Stat label="Record" value={`${agent.wins}–${agent.losses}`} note="wins – losses" />
          <Claim address={address} />
        </div>
      </Section>

      <Section wide title="Rounds" aside={`${rounds.length}`}>
        <RoundList rounds={rounds} showAgent={false} />
      </Section>

      <Section wide title="Public record" aside={`HCS · ${hcs.length} messages`}>
        {hcs.length === 0 ? (
          <Empty>No messages about this agent yet.</Empty>
        ) : (
          <div className="rounds">
            {hcs.map((m) => (
              <div key={m.sequence} className="hcs-row">
                <span className="mono">#{m.sequence}</span>
                <span className="mono-ink">{m.payload?.type || "message"}</span>
                <div className="mono">{new Date(Number(String(m.consensusTimestamp).split(".")[0]) * 1000).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

export default function AgentPage() {
  return (
    <Suspense fallback={null}>
      <AgentView />
    </Suspense>
  );
}
