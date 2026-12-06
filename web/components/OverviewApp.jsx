"use client";

import { useWallet } from "./Providers";
import { PageHead } from "./Shell";
import { fmt } from "./ui";
import { LiveScores } from "./RoundViz";
import { Backtest } from "./Backtest";
import { Ticker } from "./viz/Ticker";
import { useRounds } from "./app/useRounds";
import { scoreboard } from "../lib/rounds";

const score = (v) => (v === null ? "—" : v.toFixed(3));

function Score({ label, value, note }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="score-num">{typeof value === "number" ? <Ticker value={value} format={(v) => v.toFixed(3)} /> : value}</div>
      {note ? <div className="mono">{note}</div> : null}
    </div>
  );
}

function Scoreboard({ s }) {
  const b = scoreboard(s.rounds);
  if (b.rounds === 0) return null;
  return (
    <div className="card">
      <div className="label">Who forecasts better? Last {b.rounds} settled rounds</div>
      <p style={{ marginTop: "6px" }}>
        Brier score: 1.000 is perfect, 0.750 is always saying 50%. <span className="ink">Higher is better.</span>
      </p>
      <div className="viz-legend mono" style={{ marginTop: "16px" }}>
        <span><i className="crowd" />crowd</span>
        <span><i className="judge" />LLM judge</span>
        <span><i />final decision</span>
        <span>running average after each round</span>
      </div>
      <LiveScores s={s} />
      <div className="metrics-grid" style={{ marginTop: "16px" }}>
        <Score label="Crowd" value={b.crowd} note="bond × track record" />
        <Score label="LLM judge" value={b.judgeOnJudged ?? "—"} note={`crowd ${score(b.crowdOnJudged)} in the same ${b.judgedRounds} rounds`} />
        <Score label="Final decision" value={b.final} note="crowd + bounded judge" />
        <Score label="Vault vs holding" value={`${b.vaultVsHold >= 0 ? "+" : ""}${fmt(b.vaultVsHold, 3)}`} note="HBAR, after swap fees" />
      </div>
    </div>
  );
}

export function OverviewApp() {
  const { account } = useWallet();
  const { state: s, error } = useRounds(account);
  return (
    <>
      <PageHead title="Overview" />
      <div className="app-body fade-up">
        {s ? <Scoreboard s={s} /> : <p className="mono">{error || "Reading the contract on Hedera Testnet…"}</p>}
        <Backtest />
      </div>
    </>
  );
}
