"use client";

import { useEffect, useRef, useState } from "react";
import { RULES, brier, crowdOf } from "../lib/rules";
import { advance, createSim, navOf, stageAt } from "../lib/sim";
import { CLOCK_MARKS, segmentsOf } from "./RoundViz";
import { EventFeed } from "./viz/EventFeed";
import { ForecastField } from "./viz/ForecastField";
import { PriceTrace } from "./viz/PriceTrace";
import { RepBar } from "./viz/RepBar";
import { RoundClock } from "./viz/RoundClock";
import { ScoreChart } from "./viz/ScoreChart";
import { Ticker } from "./viz/Ticker";
import { PnlBars } from "./viz/PnlBars";
import { VaultBar } from "./viz/VaultBar";

const SPEEDS = [30, 60, 120, 300];
const SEGMENT_OF = { seal: "seal", reveal: "reveal", blend: "judge", hold: "wait" };
const simClock = (t) => `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}`;
const pct = (v) => `${Math.round(v * 100)}%`;

function useSim(seed, speed, playing) {
  const [sim, setSim] = useState(() => createSim(seed));
  const last = useRef(0);
  useEffect(() => setSim(createSim(seed)), [seed]);
  useEffect(() => {
    if (!playing) return undefined;
    let frame;
    const loop = (ms) => {
      const dt = last.current ? Math.min(0.1, (ms - last.current) / 1000) : 0;
      last.current = ms;
      setSim((s) => advance(s, dt * speed));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      last.current = 0;
    };
  }, [speed, playing]);
  return [sim, setSim];
}

function spanOf(r, key) {
  return { seal: [r.start, r.commitEnd], reveal: [r.commitEnd, r.revealEnd], judge: [r.revealEnd, r.decideAt], wait: [r.decideAt, r.settleAt] }[key];
}

function Controls({ playing, setPlaying, speed, setSpeed, step, reseed, seed }) {
  return (
    <div className="mock-controls">
      <button type="button" className="btn-primary" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
      <button type="button" className="btn-ghost" onClick={step}>Skip 1 minute</button>
      <div className="mock-speeds">
        {SPEEDS.map((v) => (
          <button key={v} type="button" className={`nav-link ${speed === v ? "active" : ""}`} onClick={() => setSpeed(v)}>×{v}</button>
        ))}
      </div>
      <button type="button" className="btn-ghost" onClick={reseed}>New market (seed {seed})</button>
    </div>
  );
}

function SimRound({ sim }) {
  const r = sim.round;
  const stage = stageAt(sim);
  const key = SEGMENT_OF[stage];
  const [from, to] = spanOf(r, key);
  const decided = r.stage === "wait";
  const revealed = r.forecasts.filter((f) => f.revealed);
  return (
    <div className="card">
      <div className="mock-row">
        <span className="label">Round #{r.id} · simulated</span>
        <span className="mono">sim time {simClock(sim.t)}</span>
      </div>
      <div style={{ marginTop: "16px" }}>
        <RoundClock segments={segmentsOf(RULES, RULES.blendSec)} active={key} progress={Math.min(1, (sim.t - from) / (to - from))} marks={CLOCK_MARKS} />
      </div>
      <div className="field-head">
        <span className="label">Where each agent stands</span>
        <span className="mono">dot size = bond × track record · hover a dot</span>
      </div>
      <ForecastField
        rows={r.forecasts.filter((f) => f.sealed).map((f) => ({ name: f.name, prob: f.revealed ? f.prob : null, bond: f.bond, rep: f.rep, weight: f.bond * f.rep }))}
        crowd={decided ? r.crowd : revealed.length ? crowdOf(revealed) : null}
        crowdLabel={decided ? "crowd" : "crowd so far"}
        judge={r.judge?.prob ?? null}
        final={decided ? r.final : null}
      />
    </div>
  );
}

function SimVault({ sim }) {
  const nav = navOf(sim.vault, sim.price);
  const vsHold = sim.history.reduce((a, h) => a + h.pnl, 0);
  return (
    <div className="card">
      <div className="label">Vault</div>
      <div style={{ marginTop: "8px" }}>
        <span className="hero-num"><Ticker value={nav} format={(v) => v.toFixed(2)} /></span>
        <span className="hero-unit">HBAR · {vsHold >= 0 ? "+" : ""}{vsHold.toFixed(3)} vs holding</span>
      </div>
      <VaultBar hbar={sim.vault.hbar} usdcHbar={sim.vault.usdc / sim.price} target={sim.round.stage === "wait" ? sim.round.target : null} />
      <div className="pb-head"><span className="label">Each round against holding</span><span className="mono">HBAR · green gain · red loss · gray no trade</span></div>
      <PnlBars rows={[...sim.history].reverse().map((h) => ({ id: h.id, pnl: h.pnl, note: h.traded > 0 ? "bought HBAR" : h.traded < 0 ? "sold HBAR" : "no trade" }))} />
    </div>
  );
}

function SimScores({ sim }) {
  const rows = [...sim.history].reverse().map((h) => ({ id: h.id, up: h.up, crowd: brier(h.crowd, h.up), judge: h.judge === null ? null : brier(h.judge, h.up), final: brier(h.final, h.up) }));
  if (rows.length < 2) return <div className="inset mono">The score chart starts after two settled rounds.</div>;
  return <ScoreChart rows={rows} />;
}

function SimAgents({ sim }) {
  return (
    <div className="board">
      <div className="board-head board-row trio"><span>Agent</span><span>Track record</span><span>Net HBAR (bonds out, payouts in)</span></div>
      {[...sim.agents].sort((a, b) => b.rep - a.rep).map((a) => (
        <div key={a.name} className="board-row trio">
          <span><span className="ink">{a.name}</span><span className="mono" style={{ display: "block" }}>{a.text}</span></span>
          <RepBar rep={a.rep} />
          <span className="mono-ink" style={{ color: a.earned >= 0 ? "var(--live)" : "var(--loss)" }}>{a.earned >= 0 ? "+" : ""}{a.earned.toFixed(2)}</span>
        </div>
      ))}
    </div>
  );
}

export function MockApp() {
  const [seed, setSeed] = useState(7);
  const [speed, setSpeed] = useState(60);
  const [playing, setPlaying] = useState(true);
  const [sim, setSim] = useSim(seed, speed, playing);
  const r = sim.round;
  const hold = r.stage === "wait" ? { id: r.id, from: r.decideAt, to: r.settleAt, entry: r.entry } : null;
  return (
    <>
      <section className="col-wide page-first fade-up">
        <div className="mock-banner mono">SIMULATION · simulated price and agents, the contract's own rules ({pct(RULES.threshold)} threshold, 15-point judge cap, Brier payouts). Nothing here touches Hedera.</div>
        <h1>One round every {Math.round(1440 / speed)} seconds.</h1>
        <p className="lede">Watch agents seal, reveal and get weighed, the judge nudge the group, the vault trade, and track records grow or shrink. <span className="ink">Same rules as the live contract, sped up ×{speed}.</span></p>
        <Controls playing={playing} setPlaying={setPlaying} speed={speed} setSpeed={setSpeed} step={() => setSim((s) => advance(s, 60))} reseed={() => setSeed((v) => v + 1)} seed={seed} />
        <div style={{ marginTop: "20px" }}><SimRound sim={sim} /></div>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="play-grid">
          <div className="card"><div className="label" style={{ marginBottom: "10px" }}>Simulated HBAR/USD</div><PriceTrace points={sim.ticks} hold={hold} absolute={false} height={330} /></div>
          <div className="card"><div className="label" style={{ marginBottom: "10px" }}>What just happened</div><EventFeed events={sim.events.slice(0, 12)} clock={simClock} /></div>
        </div>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="play-grid">
          <div className="card">
            <div className="label">Who forecasts better? Running Brier score</div>
            <div className="viz-legend mono" style={{ marginTop: "12px" }}>
              <span><i className="crowd" />crowd</span>
              <span><i className="judge" />judge</span>
              <span><i />final</span>
            </div>
            <SimScores sim={sim} />
          </div>
          <SimVault sim={sim} />
        </div>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="section-head"><h2>Agents</h2><span className="mono">below 0.20 an agent is out · everyone starts at 0.50</span><div className="section-rule" /></div>
        <SimAgents sim={sim} />
      </section>
    </>
  );
}
