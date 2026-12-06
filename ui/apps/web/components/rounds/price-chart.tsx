"use client";

import { useId, useState } from "react";
import { type Phase, phaseStart, priceFrom, roundLength } from "./mock";
import { signedPct, usd, useWidth } from "./lib";
import { current, priceRangeOf, type RoundData, stateAt, timeAt } from "./round";

const tickAt = [priceFrom, 0, phaseStart.Decide, roundLength];

export function PriceChart({
  phase,
  now,
  height = 104,
  data = current,
}: {
  phase: Phase;
  now: number;
  height?: number;
  data?: RoundData;
}) {
  const id = useId();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const live = stateAt(data, phase);
  const { prices } = data;
  const { min: priceMin, max: priceMax } = priceRangeOf(data);
  const timeOf = (t: number) => timeAt(data.opensAt, t);
  const h = height;
  const pad = 0.00035;
  const x = (t: number) => ((t - priceFrom) / (roundLength - priceFrom)) * width;
  const y = (p: number) => h - ((p - (priceMin - pad)) / (priceMax - priceMin + 2 * pad)) * h;
  const shown = prices.filter((p) => p.t <= now + 1e-9);
  const line = (points: typeof prices) =>
    points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.price).toFixed(1)}`).join("");
  const held = shown.filter((p) => p.t >= phaseStart.Decide);
  const entryY = live.entry === null ? null : y(live.entry);
  const area =
    entryY === null || held.length < 2
      ? null
      : `${line(held)}L${x(held.at(-1)!.t).toFixed(1)},${entryY}L${x(held[0]!.t).toFixed(1)},${entryY}Z`;
  const point = hover === null ? null : shown[hover];
  const last = shown.at(-1);

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg
          width={width}
          height={h + 18}
          className="block touch-none overflow-visible"
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const t = priceFrom + ((e.clientX - box.left) / width) * (roundLength - priceFrom);
            const i = Math.round((Math.min(t, now) - priceFrom) / 0.25);
            setHover(Math.max(0, Math.min(shown.length - 1, i)));
          }}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={`Chainlink HBAR/USD from ${timeOf(priceFrom).slice(0, -3)}${last ? `, ${usd(last.price)} at ${timeOf(last.t)}` : ""}`}
        >
          <defs>
            <clipPath id={`${id}-above`}>
              <rect x={0} y={0} width={width} height={entryY ?? 0} />
            </clipPath>
            <clipPath id={`${id}-below`}>
              <rect x={0} y={entryY ?? 0} width={width} height={h} />
            </clipPath>
          </defs>
          <rect
            x={x(phaseStart.Decide)}
            width={x(roundLength) - x(phaseStart.Decide)}
            y={0}
            height={h}
            className="fill-neutral-100"
          />
          <line
            x1={x(0)}
            x2={x(0)}
            y1={0}
            y2={h}
            className="stroke-border-strong"
            strokeDasharray="2 3"
          />
          <line x1={0} x2={width} y1={h} y2={h} className="stroke-border" />
          {area && (
            <>
              <path d={area} className="fill-green-100" clipPath={`url(#${id}-above)`} />
              <path d={area} className="fill-red-100" clipPath={`url(#${id}-below)`} />
            </>
          )}
          {entryY !== null && (
            <>
              <line
                x1={x(phaseStart.Decide)}
                x2={x(roundLength)}
                y1={entryY}
                y2={entryY}
                className="stroke-neutral-600"
                strokeDasharray="4 3"
              />
              <text
                x={x(roundLength) - 2}
                y={last && last.t > 20 && y(last.price) < entryY ? entryY + 11 : entryY - 4}
                textAnchor="end"
                className="fill-fg-muted text-[10px] font-medium"
              >
                Entry
              </text>
            </>
          )}
          <path
            d={line(shown)}
            fill="none"
            className="stroke-neutral-800"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          {last && !point && (
            <circle
              cx={x(last.t)}
              cy={y(last.price)}
              r={3}
              className="fill-neutral-800 stroke-surface"
              strokeWidth={1.5}
            />
          )}
          {point && (
            <>
              <line x1={x(point.t)} x2={x(point.t)} y1={0} y2={h} className="stroke-neutral-400" />
              <circle
                cx={x(point.t)}
                cy={y(point.price)}
                r={3.5}
                className="fill-surface stroke-neutral-800"
                strokeWidth={1.5}
              />
            </>
          )}
          {tickAt.map((t) => (
            <text
              key={t}
              x={x(t)}
              y={h + 13}
              textAnchor={t === priceFrom ? "start" : t === roundLength ? "end" : "middle"}
              className="fill-fg-muted text-[10px] tabular-nums"
            >
              {timeOf(t).slice(0, -3)}
            </text>
          ))}
        </svg>
      )}
      {point && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-[calc(100%+4px)] rounded-md bg-neutral-800 px-2 py-1 type-caption whitespace-nowrap text-white tabular-nums shadow-lg"
          style={{ left: Math.min(Math.max(x(point.t), 76), width - 76) }}
        >
          {timeOf(point.t)} · {usd(point.price)}
          {live.entry !== null && point.t >= phaseStart.Decide && (
            <span className="text-white/70"> · {signedPct(point.price / live.entry - 1)}</span>
          )}
        </div>
      )}
    </div>
  );
}
