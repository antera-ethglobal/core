"use client";

import { cn } from "@repo/ui/cn";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { type Phase, round } from "@/components/rounds/mock";
import { useWidth } from "@/components/rounds/lib";
import { dollars, fmt, n, signed, signedPct, tone } from "./format";
import { history, liveResult, pastResults, since, type Vault } from "./mock";

export function Rows({ phase, vault }: { phase: Phase; vault: Vault }) {
  return (
    <section aria-label="The vault over time" className="flex flex-col border-t border-border">
      <Row
        label="Value"
        figure={<Figure main={`${fmt(vault.value)} HBAR`} sub={dollars(vault.usd)} />}
      >
        <span className="type-caption text-fg-muted tabular-nums">
          {fmt(vault.sharePrice, 4)} HBAR a share · {n(Math.round(vault.shares))} shares
        </span>
      </Row>
      <AgainstHolding />
      <PerRound phase={phase} />
    </section>
  );
}

function Row({
  label,
  figure,
  children,
}: {
  label: string;
  figure: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b border-border py-3.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_13rem]">
      <span className="type-body-sm text-fg-muted">{label}</span>
      <div className="order-last col-span-2 min-w-0 sm:order-none sm:col-span-1">{children}</div>
      {figure}
    </div>
  );
}

function Figure({ main, sub, className }: { main: ReactNode; sub: ReactNode; className?: string }) {
  return (
    <div aria-live="polite" className="flex flex-col items-end gap-0.5 text-right tabular-nums">
      <span className={cn("type-body font-medium", className)}>{main}</span>
      <span className="type-caption text-fg-muted">{sub}</span>
    </div>
  );
}


function AgainstHolding() {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const h = 40;
  const values = history.map((p) => p.pct);
  const lo = Math.min(0, ...values);
  const hi = Math.max(...values);
  const x = (i: number) => (i / (history.length - 1)) * width;
  const y = (v: number) => 3 + (1 - (v - lo) / (hi - lo)) * (h - 6);
  const path = history
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`)
    .join("");
  const point = history[hover ?? history.length - 1]!;

  return (
    <Row
      label="Against holding"
      figure={
        <Figure
          main={signedPct(point.pct)}
          className={tone(point.pct)}
          sub={hover === null ? `since ${since}` : point.label}
        />
      }
    >
      <div ref={ref} className="h-10">
        {width > 0 && (
          <svg
            width={width}
            height={h}
            className="block touch-none overflow-visible"
            role="img"
            aria-label={`The vault against just holding its HBAR and USDC, from 0% on ${since} to ${signedPct(history.at(-1)!.pct)} today`}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const i = Math.round(((e.clientX - box.left) / width) * (history.length - 1));
              setHover(Math.max(0, Math.min(history.length - 1, i)));
            }}
            onPointerLeave={() => setHover(null)}
          >
            <line
              x1={0}
              x2={width}
              y1={y(0)}
              y2={y(0)}
              className="stroke-border-strong"
              strokeDasharray="2 3"
            />
            <text x={width} y={y(0) + 12} textAnchor="end" className="fill-fg-muted text-[10px]">
              holding
            </text>
            <path
              d={path}
              fill="none"
              className="stroke-fg"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            <circle
              cx={x(hover ?? history.length - 1)}
              cy={y(point.pct)}
              r={3}
              className="fill-fg"
            />
          </svg>
        )}
      </div>
    </Row>
  );
}


function PerRound({ phase }: { phase: Phase }) {
  const live = liveResult(phase);
  const rounds = live ? [...pastResults, live] : pastResults;
  const [hover, setHover] = useState<number | null>(null);
  const shown = rounds.find((r) => r.n === hover) ?? rounds.at(-1)!;
  const top = Math.max(...rounds.map((r) => Math.abs(r.pct)));

  return (
    <Row
      label="Per round"
      figure={
        <Figure
          main={
            <>
              <span className={tone(shown.hbar)}>{signed(shown.hbar)} HBAR</span>
              <span className="ml-1.5 type-caption font-normal text-fg-muted">
                {signedPct(shown.pct)}
              </span>
            </>
          }
          sub={
            <>
              {shown.settled ? `Round ${n(shown.n)}` : `Round ${n(shown.n)} so far`}
              {shown.toAgents > 0 && `, ${fmt(shown.toAgents)} to the agents`}
              {shown.fromBonds > 0 && ", paid by the bonds"}
            </>
          }
        />
      }
    >
      <ol
        aria-label="The vault against holding in each round"
        className="flex h-10 items-stretch gap-1"
        onPointerLeave={() => setHover(null)}
      >
        {rounds.map((r) => {
          const size = `${Math.max(6, (Math.abs(r.pct) / top) * 50)}%`;
          return (
            <li key={r.n} className="flex flex-1">
              <Link
                href={r.n === round.n ? "/app/rounds" : `/app/rounds/${r.n}`}
                aria-label={`Round ${n(r.n)}: ${signed(r.hbar)} HBAR, ${signedPct(r.pct)} against holding${r.settled ? "" : ", not settled yet"}`}
                onPointerEnter={() => setHover(r.n)}
                onFocus={() => setHover(r.n)}
                onBlur={() => setHover(null)}
                className="group relative flex flex-1 rounded-sm outline-offset-2 hover:bg-fg/5 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-border" />
                <span
                  aria-hidden
                  style={{ height: size }}
                  className={cn(
                    "absolute inset-x-[30%] rounded-[2px]",
                    r.pct >= 0 ? "bottom-1/2" : "top-1/2",
                    r.pct >= 0 ? "bg-success" : "bg-danger",
                    !r.settled && "opacity-40",
                    hover !== null && hover !== r.n && "opacity-30",
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </Row>
  );
}
