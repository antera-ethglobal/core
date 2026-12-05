"use client";

import { useEffect, useState } from "react";
import { RepPaths } from "./viz/RepPaths";

const SUMMARY = ["crowd", "final", "judgeStandIn"];

const day = (t) => new Date(t * 1000).toLocaleDateString("en", { month: "short", day: "numeric" });
const num = (v) => v.toFixed(3);
const halves = (s) => `${num(s.first)} first half · ${num(s.second)} second half`;

function Result({ label, value, note }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="score-num">{num(value)}</div>
      <div className="mono">{note}</div>
    </div>
  );
}

export function Backtest() {
  const [report, setReport] = useState(null);
  useEffect(() => {
    fetch("/backtest.json")
      .then((res) => (res.ok ? res.json() : null))
      .then(setReport)
      .catch(() => {});
  }, []);
  if (!report?.scores?.final) return null;
  const { scores, coinFlip } = report;
  const forecasters = Object.entries(scores)
    .filter(([name]) => !SUMMARY.includes(name))
    .sort((a, b) => b[1].all - a[1].all);
  const edge = scores.final.all - coinFlip;
  const paths = report.reputation.map(({ judgeStandIn, ...forecasterReps }) => forecasterReps);
  return (
    <div className="card">
      <div className="label">Replayed on {report.rounds} past rounds · {day(report.from)} to {day(report.to)}</div>
      <p style={{ marginTop: "6px" }}>
        Real Chainlink prints and exchange prices, run through the same rules as the contract.{" "}
        <span className="ink">
          The final decision scores {num(scores.final.all)}, {num(Math.abs(edge))} {edge >= 0 ? "above" : "below"} always saying 50%.
        </span>
      </p>
      <div className="metrics-grid" style={{ marginTop: "16px" }}>
        <Result label="Final decision" value={scores.final.all} note={halves(scores.final)} />
        <Result label="Crowd alone" value={scores.crowd.all} note={halves(scores.crowd)} />
        {scores.judgeStandIn ? <Result label="Judge stand-in" value={scores.judgeStandIn.all} note={halves(scores.judgeStandIn)} /> : null}
        <Result label="Always 50%" value={coinFlip} note="the line to beat" />
      </div>
      <div className="label" style={{ marginTop: "22px" }}>Forecasters' track record over the replay · starts at 0.50, out below 0.20 (dotted lines)</div>
      <RepPaths points={paths} />
      <p className="mono" style={{ marginTop: "8px" }}>forecasters: {forecasters.map(([name, s]) => `${name} ${num(s.all)}`).join(" · ")}</p>
      <p className="mono" style={{ marginTop: "6px" }}>judge {report.judge}</p>
    </div>
  );
}
