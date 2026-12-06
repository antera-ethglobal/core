"use client";

import { cn } from "@repo/ui/cn";
import { useEffect, useState } from "react";
import { SectionHead } from "../rounds/lib";

type Point = Record<string, number>;
type Report = {
  rounds: number;
  from: number;
  to: number;
  coinFlip: number;
  scores: Record<string, { all: number; first: number; second: number }>;
  reputation: Point[];
};

const SUMMARY = ["crowd", "final", "judgeStandIn"];
const W = 640;
const H = 220;
const PAD = { top: 12, right: 92, bottom: 28, left: 34 };

const day = (t: number) => new Date(t * 1000).toLocaleDateString("en", { month: "short", day: "numeric" });
const num = (v: number) => v.toFixed(3);

function Paths({ points, start, prune }: { points: Point[]; start: number; prune: number }) {
  const keys = Object.keys(points[0]!).filter((k) => k !== "t" && k !== "judgeStandIn");
  const last = points.at(-1)!;
  const values = [...points.flatMap((p) => keys.map((k) => p[k]!)), start, prune];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const t0 = points[0]!.t!;
  const t1 = last.t!;
  const x = (t: number) => PAD.left + ((t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - ((v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const ends = keys.map((k) => ({ k, y: y(last[k]!) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i]!.y = Math.max(ends[i]!.y, ends[i - 1]!.y + 13);
  for (let i = ends.length - 1; i >= 0; i--) ends[i]!.y = Math.min(ends[i]!.y, H - PAD.bottom + 8 - (ends.length - 1 - i) * 13);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Track record of each forecaster over the replayed rounds">
      {[start, prune].map((level) => (
        <g key={level}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(level)} y2={y(level)} className="stroke-rose-300" strokeDasharray="3 4" />
          <text x={PAD.left - 6} y={y(level) + 4} textAnchor="end" className="fill-fg-muted font-mono text-[10px]">
            {level.toFixed(2)}
          </text>
        </g>
      ))}
      <text x={PAD.left} y={H - 8} className="fill-fg-muted font-mono text-[10px]">{day(t0)}</text>
      <text x={W - PAD.right} y={H - 8} textAnchor="end" className="fill-fg-muted font-mono text-[10px]">{day(t1)}</text>
      {keys.map((k) => {
        const rising = last[k]! >= start;
        const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t!).toFixed(1)},${y(p[k]!).toFixed(1)}`).join("");
        const end = ends.find((e) => e.k === k)!;
        return (
          <g key={k}>
            <path d={d} fill="none" strokeWidth={rising ? 2 : 1.25} strokeLinejoin="round" className={rising ? "stroke-rose-800" : "stroke-neutral-400"} />
            <text x={W - PAD.right + 8} y={end.y + 4} className={cn("font-mono text-[11px]", rising ? "fill-rose-800" : "fill-fg-muted")}>
              {k} {last[k]!.toFixed(2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function Replay() {
  const [report, setReport] = useState<Report | null>(null);
  useEffect(() => {
    fetch("/backtest.json")
      .then((res) => (res.ok ? (res.json() as Promise<Report>) : null))
      .then(setReport)
      .catch(() => null);
  }, []);
  if (!report?.scores.final) return null;
  const { scores, coinFlip } = report;
  const final = scores.final!;
  const singles = Object.entries(scores)
    .filter(([name]) => !SUMMARY.includes(name))
    .sort((a, b) => b[1].all - a[1].all);
  const best = singles[0]![1].all;
  const edge = final.all - coinFlip;
  const out = Object.keys(report.reputation.at(-1)!).filter((k) => k !== "t" && k !== "judgeStandIn" && report.reputation.at(-1)![k]! < 0.2);
  return (
    <section className="flex flex-col gap-5">
      <SectionHead title="Replayed on past rounds">
        {report.rounds} rounds · {day(report.from)} to {day(report.to)}
      </SectionHead>
      <p className="max-w-2xl text-pretty text-fg-muted">
        Real exchange and Chainlink prices, run through the same rules as the contract. A score of 1 is perfect, and always
        saying 50% scores {coinFlip.toFixed(2)}. The final decision scored {num(final.all)}
        {final.all > best ? ", more than any single forecaster" : ""}, but only {num(Math.abs(edge))} {edge >= 0 ? "above" : "below"} always
        saying 50%. That is too little to call skill, and we don't.
      </p>
      <div className="grid gap-8 md:grid-cols-[1fr_20rem] md:items-start">
        <div className="flex flex-col gap-2">
          <Paths points={report.reputation} start={0.5} prune={0.2} />
          <p className="type-caption text-fg-muted text-pretty">
            Track record over the replay. It starts at 0.50, and below 0.20 an agent can't take a seat.
            {out.length > 0 && ` ${out.join(", ")} fell out; the rules, not a person, removed them.`}
          </p>
        </div>
        <table className="w-full type-body-sm tabular-nums">
          <thead className="type-caption text-fg-muted">
            <tr className="h-9 border-b border-border text-left">
              <th className="font-normal">Score</th>
              <th className="text-right font-normal">First half</th>
              <th className="text-right font-normal">Second</th>
              <th className="text-right font-normal">All</th>
            </tr>
          </thead>
          <tbody>
            {[...singles, ["crowd", scores.crowd!], ["final decision", final]].map(([name, s]) => {
              const row = s as { all: number; first: number; second: number };
              return (
                <tr key={name as string} className={cn("h-9 border-b border-border/70", name === "final decision" && "font-medium text-rose-800")}>
                  <td>{name as string}</td>
                  <td className="text-right">{num(row.first)}</td>
                  <td className="text-right">{num(row.second)}</td>
                  <td className="text-right">{num(row.all)}</td>
                </tr>
              );
            })}
            <tr className="h-9 text-fg-muted">
              <td colSpan={3}>always 50%</td>
              <td className="text-right">{num(coinFlip)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="type-caption text-fg-muted text-pretty">
        The judge is not replayed here, because a language model can't be rerun on past prices. A simple rule takes its seat, capped at 15 points like the real one.
      </p>
    </section>
  );
}
