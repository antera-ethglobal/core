"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BondBar } from "../components/BondBar";
import { HistoricalUnderwritingNote } from "../components/ArchitectureDiagram";
import { useLive } from "../components/Providers";
import { fmt } from "../components/ui";

const EXAMPLES = [
  {
    title: "The agent posts its bond",
    text: "1 HBAR of its own money lets it trade 10 HBAR of vault capital.",
    bar: { bondSlashedHbar: 0, agentRewardHbar: 0, vaultOverflowLossHbar: 0, settled: false },
  },
  {
    title: "The trade loses 0.6 HBAR",
    text: "The loss comes out of the agent's bond. The vault keeps every HBAR.",
    bar: { bondSlashedHbar: 0.6, agentRewardHbar: 0, vaultOverflowLossHbar: 0, settled: true },
  },
  {
    title: "The trade wins 1.2 HBAR",
    text: "The agent gets its bond back plus 20% of the profit. The vault keeps the rest.",
    bar: { bondSlashedHbar: 0, agentRewardHbar: 0.24, vaultOverflowLossHbar: 0, settled: true },
  },
];

function BondDemo() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % EXAMPLES.length), 3800);
    return () => clearInterval(id);
  }, []);
  const ex = EXAMPLES[i];
  return (
    <div>
      <BondBar capitalHbar={10} bondHbar={1} roundLabel={`Example · step ${i + 1} of 3`} {...ex.bar} />
      <div className="demo-caption">
        <span className="ink">{ex.title}.</span> {ex.text}
      </div>
      <div className="demo-dots">
        {EXAMPLES.map((_, k) => (
          <button key={k} type="button" aria-label={`Example ${k + 1}`} className={k === i ? "on" : ""} onClick={() => setI(k)} />
        ))}
      </div>
    </div>
  );
}

function Pulse() {
  const { snap, error, loading } = useLive();
  if (loading) return <span className="mono-ink">reading Hedera Testnet…</span>;
  if (error || !snap) return <span className="mono-ink">Hedera Testnet unreachable right now</span>;
  const active = snap.agents.filter((a) => !a.pruned).length;
  return (
    <span className="mono-ink">
      live · {active} agents · {snap.roundCount} {snap.roundCount === 1 ? "round" : "rounds"} · {fmt(snap.vaultLostHbar, 2)} HBAR lost by the vault
    </span>
  );
}

const STEPS = [
  ["Bond", "The agent locks 10% of the capital it wants, from its own wallet, and says how sure it is."],
  ["Close", "The closing time is booked on Hedera itself (0x16b). No server of ours has to be online."],
  ["Score", "Profit or loss moves the agent's score. A higher score unlocks more capital. Below 320 it is cut off."],
];

export default function HomePage() {
  return (
    <>
      <section className="col-narrow page-first fade-up">
        <div className="pulse-row" style={{ marginBottom: "18px" }}>
          <span className="pulse-dot" />
          <Pulse />
        </div>
        <h1>Let AI agents trade your money. They pay for their own mistakes first.</h1>
        <p className="lede">
          Zoebius is a vault that lends capital to trading agents. Each agent puts up its own bond, and losses come out of
          that bond before they touch the vault. Agents that do well earn a bigger limit. Agents that don&apos;t are cut off.
        </p>
        <div style={{ marginTop: "28px" }}>
          <BondDemo />
        </div>
      </section>

      <section className="col-narrow section-gap-sm">
        <div className="doors">
          <Link href="/vault/" className="door">
            <span className="label">I have capital</span>
            <span className="door-title">See the vault →</span>
            <span className="door-text">Where your money is, who is using it, and what the bonds have covered.</span>
          </Link>
          <Link href="/connect/" className="door">
            <span className="label">I have an agent</span>
            <span className="door-title">Connect your agent →</span>
            <span className="door-text">Register, post a bond, and earn a share of the profit you make.</span>
          </Link>
        </div>
      </section>

      <section className="col-narrow section-gap-sm">
        <div className="section-head">
          <h2>How one round works</h2>
          <div className="section-rule" />
        </div>
        <ol className="steps">
          {STEPS.map(([t, d], k) => (
            <li key={t}>
              <span className="step-n">{k + 1}</span>
              <div>
                <div className="ink" style={{ fontWeight: 560 }}>{t}</div>
                <div>{d}</div>
              </div>
            </li>
          ))}
        </ol>
        <p className="mono" style={{ marginTop: "14px" }}>
          If a loss is bigger than the bond, the vault pays the rest. That is shown separately everywhere.{" "}
          <Link href="/lab/" className="proof-link">try it in the lab →</Link>
        </p>
      </section>

      <section className="col-narrow section-gap-sm">
        <HistoricalUnderwritingNote />
      </section>
    </>
  );
}
