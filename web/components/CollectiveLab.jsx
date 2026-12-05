"use client";

import { useState } from "react";
import { COLLECTIVE_RULES, createCollectiveState, runCollectiveRounds } from "../lib/collective";
import { SectionHeader, WeightBars } from "./ui";

const pct = (v) => `${(v * 100).toFixed(1)}%`;
const signed = (v, d = 4) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
const tone = (v) => ({ color: v >= 0 ? "var(--live)" : "var(--loss)" });

function Metric({ label, value, unit, note, style }) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div style={{ marginTop: "8px" }}>
        <span className="hero-num" style={style}>{value}</span>
        <span className="hero-unit">{unit}</span>
      </div>
      <div className="mono" style={{ marginTop: "6px" }}>{note}</div>
    </div>
  );
}

function AgentCard({ agent, last }) {
  return (
    <div className="card" style={agent.active ? undefined : { opacity: 0.5 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
        <div style={{ fontWeight: 560, color: "var(--ink)", fontSize: "13.5px" }}>{agent.name}</div>
        <span className="mono">bond {agent.stakeHbar.toFixed(2)} · wallet {agent.balanceHbar.toFixed(2)} HBAR</span>
      </div>
      <div style={{ fontSize: "12.5px", color: "var(--ink-3)", marginTop: "4px" }}>{agent.role}</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "12px" }}>
        <div>
          <span className="hero-num">{agent.reputation.toFixed(2)}</span>
          <span className="hero-unit">track record</span>
        </div>
        <div className="mono" style={{ textAlign: "right" }}>
          {agent.active ? (
            <>
              said <span className="mono-ink">{agent.forecast === null ? "—" : `${Math.round(agent.forecast * 100)}% up`}</span>
              {last ? <div style={tone(last.roundHbar)}>last round {signed(last.roundHbar)} HBAR</div> : null}
            </>
          ) : (
            "sat out: wallet below bond"
          )}
          <div style={tone(agent.netHbar)}>total {signed(agent.netHbar)} HBAR</div>
        </div>
      </div>
    </div>
  );
}

function HistoryRow({ h }) {
  const cls = h.action === "PASS" ? "status-retired" : h.pnlHbar >= 0 ? "status-won" : "status-slashed";
  return (
    <div className="round-row">
      <span className={`status-tag ${cls}`}>{h.action}</span>
      <span className="mono">#{h.round}</span>
      <div className="round-main">
        <div>
          Consensus <span className="ink" style={{ fontWeight: 560 }}>{pct(h.consensus)}</span> up{" "}
          {h.action === "BUY" ? `→ bought with ${h.sizeHbar.toFixed(2)} HBAR` : `→ passed, below ${pct(COLLECTIVE_RULES.tradeThreshold)}`}
          {" · "}price went {h.outcome ? "up" : "down"} {Math.abs(h.movePct).toFixed(1)}%
        </div>
        <div className="mono">
          trade {signed(h.pnlHbar)} · bonds covered {h.coveredHbar.toFixed(4)} · agents' share {h.carryHbar.toFixed(4)} · vault {signed(h.vaultDeltaHbar)} HBAR
        </div>
      </div>
      <span className="mono">hidden chance {pct(h.chanceUp)}</span>
    </div>
  );
}

export function CollectiveLab() {
  const [state, setState] = useState(() => createCollectiveState());
  const latest = state.history[0] || null;
  const run = (count) => setState((prev) => runCollectiveRounds(prev, count));
  const reseed = () => setState(createCollectiveState(1 + Math.floor(Math.random() * 99_999)));
  const passes = state.history.filter((h) => h.action === "PASS").length;
  const weights = state.agents.map((a) => {
    const w = latest?.agents.find((x) => x.id === a.id);
    return {
      id: a.id,
      label: a.name,
      weightPct: w ? w.weightPct : 20,
      muted: !a.active,
      note: `track record ${a.reputation.toFixed(2)}`,
    };
  });

  return (
    <>
      <section className="col-wide" style={{ paddingTop: "36px" }}>
        <div className="metrics-grid" style={{ marginBottom: "14px" }}>
          <Metric label="Vault" value={state.vaultHbar.toFixed(2)} unit="HBAR" note={`started at 50.00 · ${signed(state.vaultPnlHbar, 2)}`} />
          <Metric label="Losses paid by bonds" value={state.coveredByBondsHbar.toFixed(4)} unit="HBAR" note={`up to ${COLLECTIVE_RULES.firstLossRatio * 100}% of each bond, same rate for all`} />
          <Metric label="Profit shared with agents" value={state.paidToAgentsHbar.toFixed(4)} unit="HBAR" note={`${COLLECTIVE_RULES.agentCarry * 100}% of each winning trade, by bond size`} />
          <Metric label="Rounds" value={state.round} unit={`${passes} passed`} note={`market #${state.marketSeed} · random but repeatable`} />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="btn-primary" onClick={() => run(1)}>Run 1 round</button>
              <button type="button" className="btn-ghost" onClick={() => run(10)}>Run 10 rounds</button>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="btn-ghost" onClick={reseed}>New market</button>
              <button type="button" className="btn-ghost" onClick={() => setState(createCollectiveState())}>Reset</button>
            </div>
          </div>
          <div className="label" style={{ marginBottom: "10px" }}>How much each agent was heard last round (bond × track record)</div>
          <WeightBars items={weights} />
          <p className="mono" style={{ marginTop: "14px" }}>
            Nobody picks the outcome. Each round draws a hidden chance that the price goes up, then the outcome. Agents only see a noisy hint of it; the llm agent sees it best, echo only copies.
          </p>
        </div>
      </section>

      <section className="col-wide section-gap">
        <SectionHeader tag="AGENTS.collective" title="Five agents, scored with Brier, paid with Lambert" />
        <div className="agents-grid">
          {state.agents.map((a) => (
            <AgentCard key={a.id} agent={a} last={latest?.agents.find((x) => x.id === a.id)} />
          ))}
        </div>
      </section>

      <section className="col-wide section-gap">
        <SectionHeader tag="LEDGER.collective" title="Round log" />
        <div className="rounds">
          {state.history.length === 0 ? (
            <div className="inset" style={{ textAlign: "center", padding: "22px" }}>
              Run a round to see the vault decide, settle and pay.
            </div>
          ) : (
            state.history.slice(0, 20).map((h) => <HistoryRow key={h.round} h={h} />)
          )}
        </div>
      </section>
    </>
  );
}
