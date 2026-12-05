"use client";

import { useState } from "react";
import { TIERS } from "../lib/chain";

export function Section({ title, aside, children, wide = false, first = false }) {
  return (
    <section className={`${wide ? "col-wide" : "col-narrow"} ${first ? "page-first" : "section-gap-sm"}`}>
      {title ? (
        <div className="section-head">
          <h2>{title}</h2>
          {aside ? <span className="mono">{aside}</span> : null}
          <div className="section-rule" />
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, note, tone }) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div style={{ marginTop: "8px" }}>
        <span className="hero-num" style={tone ? { color: `var(--${tone})` } : undefined}>
          {value}
        </span>
        {unit ? <span className="hero-unit">{unit}</span> : null}
      </div>
      {note ? <div className="mono" style={{ marginTop: "6px" }}>{note}</div> : null}
    </div>
  );
}

export function fmt(n, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Number(n).toFixed(digits);
}

export function TxButton({ label, busyLabel = "Waiting for wallet…", onRun, disabled, primary = true, hint }) {
  const [state, setState] = useState({ busy: false, msg: "", ok: false });

  const run = async () => {
    setState({ busy: true, msg: "", ok: false });
    try {
      const hash = await onRun();
      setState({ busy: false, msg: hash ? `done · ${hash.slice(0, 10)}…` : "done", ok: true });
    } catch (err) {
      const msg = err?.code === 4001 ? "cancelled in wallet" : (err?.message || "failed").slice(0, 90);
      setState({ busy: false, msg, ok: false });
    }
  };

  return (
    <div className="tx-row">
      <button
        type="button"
        className={primary ? "btn-primary" : "btn-ghost"}
        disabled={disabled || state.busy}
        onClick={run}
      >
        {state.busy ? busyLabel : label}
      </button>
      {state.msg ? (
        <span className="mono" style={{ color: state.ok ? "var(--live)" : "var(--loss)" }}>
          {state.msg}
        </span>
      ) : hint ? (
        <span className="mono">{hint}</span>
      ) : null}
    </div>
  );
}

export function ScoreRuler({ score, pruned }) {
  const pct = Math.max(0, Math.min(100, (score / 1000) * 100));
  return (
    <div className="ruler">
      <div className="ruler-track">
        <div className="ruler-fill" style={{ width: `${pct}%`, background: pruned ? "var(--loss)" : "var(--ink)" }} />
        {TIERS.slice(1).map((t) => (
          <span key={t.min} className="ruler-notch" style={{ left: `${t.min / 10}%` }} />
        ))}
      </div>
      <div className="ruler-labels">
        {TIERS.slice(1).map((t) => (
          <span key={t.min} style={{ left: `${t.min / 10}%` }}>
            {t.min}
          </span>
        ))}
      </div>
    </div>
  );
}

export function StatusTag({ agent }) {
  if (agent.pruned) return <span className="status-tag status-slashed">pruned</span>;
  if (agent.wins + agent.losses === 0) return <span className="status-tag status-retired">new</span>;
  return <span className="status-tag status-won">active</span>;
}

export function Empty({ children }) {
  return <div className="inset" style={{ textAlign: "center", padding: "22px" }}>{children}</div>;
}

export function Tip({ text }) {
  if (!text) return null;
  return (
    <span className="tip-wrap">
      <button type="button" className="tip-btn" aria-label={text}>
        ?
      </button>
      <span className="tip-pop" role="tooltip">
        {text}
      </span>
    </span>
  );
}

export function VerifyBadge({ ok = true, label, tip }) {
  return (
    <span className="verify-ok">
      <span className="verify-mark" style={!ok ? { color: "var(--ink-3)" } : undefined}>
        {ok ? "✓" : "—"}
      </span>
      <span>{label}</span>
      {tip ? <Tip text={tip} /> : null}
    </span>
  );
}

export function WeightBars({ items = [] }) {
  if (!items.length) return <Empty>No active agents in registry.</Empty>;
  return (
    <div className="weight-list">
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, Number(item.weightPct || 0)));
        return (
          <div key={item.id || item.label} className="weight-row">
            <span className={item.muted ? "mono" : "mono-ink"} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {item.label}
            </span>
            <div className="weight-track" aria-label={`${item.label}: ${pct}%`}>
              <div
                className={`weight-fill ${item.muted ? "muted" : ""}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="mono" style={{ textAlign: "right" }}>
              {pct.toFixed(1)}% {item.note ? `· ${item.note}` : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function SectionHeader({ tag, title }) {
  return (
    <div className="section-head">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="11" height="11" rx="2.5" stroke="var(--ink)" strokeWidth="1.2" />
        <line x1="4.2" y1="7" x2="9.8" y2="7" stroke="var(--ink)" strokeWidth="1.2" />
      </svg>
      <h2>{title}</h2>
      <span className="mono">{tag}</span>
      <div className="section-rule" />
    </div>
  );
}
