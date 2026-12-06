"use client";

import { cn } from "@repo/ui/cn";
import { type KeyboardEvent, useState } from "react";
import { signed, useWidth } from "@/components/rounds/lib";
import { fmt } from "@/components/vault/format";
import { type Point, type Range, ranges, resultOf, type Sources, totalOf } from "./mock";


export const sources: { key: keyof Sources; label: string; fill: string; swatch: string }[] = [
  { key: "vault", label: "Vault share", fill: "fill-rose-200", swatch: "bg-rose-200" },
  { key: "backings", label: "Backings", fill: "fill-neutral-400", swatch: "bg-neutral-400" },
  { key: "bonds", label: "Forecast bonds", fill: "fill-rose-800", swatch: "bg-rose-800" },
];

export function Swatch({ className }: { className: string }) {
  return (
    <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-[3px]", className)} />
  );
}

function niceStep(max: number) {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 2.5, 5, 10].find((u) => u * pow >= raw)! * pow;
  return unit;
}

export function RangeButtons({ range, onChange }: { range: Range; onChange: (r: Range) => void }) {
  return (
    <div role="group" aria-label="Range" className="flex gap-0.5 rounded-full bg-fg/5 p-0.5">
      {ranges.map((r) => (
        <button
          key={r.id}
          type="button"
          aria-pressed={r.id === range}
          onClick={() => onChange(r.id)}
          className={cn(
            "h-7 rounded-full px-3 type-caption font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            r.id === range
              ? "bg-surface text-fg shadow-[0_1px_2px_rgb(0_0_0/0.08)] inset-ring inset-ring-border"
              : "text-fg-muted hover:text-fg",
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

export function Legend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 type-caption text-fg-muted">
      {sources.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <Swatch className={s.swatch} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function ValueChart({ points, range }: { points: Point[]; range: Range }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const h = width < 480 ? 184 : 232;
  const top = 10;
  const bottom = 22;
  const right = 40;
  const plotW = Math.max(0, width - right);
  const plotH = h - top - bottom;

  const max = Math.max(...points.map(totalOf), 1);
  const step = niceStep(max);
  const yMax = Math.ceil((max * 1.06) / step) * step;
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const x = (i: number) => (points.length === 1 ? plotW : (i / (points.length - 1)) * plotW);
  const y = (v: number) => top + (1 - v / yMax) * plotH;

  const stacks = points.map((p) => {
    const a = p.values.vault;
    const b = a + p.values.backings;
    return [0, a, b, b + p.values.bonds];
  });
  const line = (level: number) =>
    stacks.map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s[level]!).toFixed(1)}`).join("");
  const band = (level: number) => {
    const upper = stacks.map(
      (s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s[level + 1]!).toFixed(1)}`,
    );
    const lower = stacks.map((s, i) => `L${x(i).toFixed(1)},${y(s[level]!).toFixed(1)}`).reverse();
    return `${upper.join("")}${lower.join("")}Z`;
  };

  const at = hover ?? null;
  const shown = at === null ? null : points[at]!;
  const last = points.length - 1;
  const xLabels = [0, Math.round(last / 2), last];

  function pick(clientX: number, box: DOMRect) {
    const i = Math.round(((clientX - box.left) / plotW) * last);
    setHover(Math.max(0, Math.min(last, i)));
  }

  function onKey(e: KeyboardEvent) {
    const keys: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
    };
    if (e.key in keys) {
      e.preventDefault();
      setHover((i) => Math.max(0, Math.min(last, (i ?? last) + keys[e.key]!)));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setHover(e.key === "Home" ? 0 : last);
    } else if (e.key === "Escape") {
      setHover(null);
    }
  }

  const first = points[0]!;
  const end = points[last]!;
  const summary = `Your value from ${fmt(totalOf(first))} HBAR (${first.label}) to ${fmt(totalOf(end))} HBAR now, split into vault share, backings and forecast bonds. Use the arrow keys to read each ${range === "today" ? "round" : "day"}.`;

  return (
    <div ref={ref} className="relative" style={{ height: h }}>
      {width > 0 && (
        <>
          <svg
            key={range}
            width={width}
            height={h}
            role="img"
            aria-label={summary}
            tabIndex={0}
            onKeyDown={onKey}
            onBlur={() => setHover(null)}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setHover(null)}
            className="block touch-pan-y rounded-sm outline-offset-4 select-none focus-visible:outline-2 focus-visible:outline-accent motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={0}
                  x2={plotW}
                  y1={y(t)}
                  y2={y(t)}
                  className={t === 0 ? "stroke-border-strong" : "stroke-border"}
                  strokeDasharray={t === 0 ? undefined : "2 3"}
                />
                <text
                  x={width}
                  y={y(t) + 3.5}
                  textAnchor="end"
                  className="fill-fg-muted text-[11px] tabular-nums"
                >
                  {t.toLocaleString("en-US")}
                </text>
              </g>
            ))}

            {sources.map((s, level) => (
              <path key={s.key} d={band(level)} className={s.fill} />
            ))}
            <path d={line(1)} fill="none" className="stroke-surface" strokeWidth={2} />
            <path d={line(2)} fill="none" className="stroke-surface" strokeWidth={2} />
            <path
              d={line(3)}
              fill="none"
              className="stroke-fg"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />

            {xLabels.map((i, k) => (
              <text
                key={`${i}-${k}`}
                x={x(i)}
                y={h - 5}
                textAnchor={k === 0 ? "start" : k === 2 ? "end" : "middle"}
                className="fill-fg-muted text-[11px] tabular-nums"
              >
                {i === last ? "Now" : shortLabel(points[i]!)}
              </text>
            ))}

            {shown ? (
              <g>
                <line
                  x1={x(at!)}
                  x2={x(at!)}
                  y1={top}
                  y2={top + plotH}
                  className="stroke-fg/40"
                  strokeWidth={1}
                />
                <circle
                  cx={x(at!)}
                  cy={y(stacks[at!]![3]!)}
                  r={4}
                  className="fill-fg stroke-surface"
                  strokeWidth={2}
                />
              </g>
            ) : (
              <circle
                cx={x(last)}
                cy={y(stacks[last]![3]!)}
                r={3.5}
                className="fill-fg stroke-surface"
                strokeWidth={2}
              />
            )}
          </svg>
          {shown && <Reading point={shown} left={x(at!)} width={plotW} />}
        </>
      )}
    </div>
  );
}

const shortLabel = (p: Point) => p.label.replace("Round ", "#");

function Reading({ point, left, width }: { point: Point; left: number; width: number }) {
  const flip = left > width * 0.6;
  const result = resultOf(point);
  const daily = point.key.startsWith("d") || point.key === "today";
  const period =
    point.key === "start"
      ? null
      : point.now
        ? daily
          ? "Today so far"
          : "This round"
        : daily
          ? "That day"
          : "That round";
  return (
    <div
      aria-live="polite"
      style={{ left }}
      className={cn(
        "pointer-events-none absolute top-1 z-10 w-52 rounded-lg bg-neutral-800 px-3 py-2.5 type-caption text-white tabular-nums shadow-lg",
        flip ? "-translate-x-[calc(100%+12px)]" : "translate-x-3",
      )}
    >
      <p className="font-medium">{point.label}</p>
      {point.note && <p className="text-white/60">{point.note}</p>}
      <dl className="mt-2 flex flex-col gap-1">
        {sources.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <Swatch className={cn(s.swatch, "ring-1 ring-white/30")} />
            <dt className="flex-1 text-white/75">{s.label}</dt>
            <dd>{point.values[s.key] > 0.05 ? fmt(point.values[s.key]) : "–"}</dd>
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2 border-t border-white/15 pt-1.5">
          <dt className="flex-1 text-white/75">Total</dt>
          <dd className="font-medium">{fmt(totalOf(point))} HBAR</dd>
        </div>
        {period && (
          <div className="flex items-center gap-2">
            <dt className="flex-1 text-white/75">{period}</dt>
            <dd
              className={
                Math.abs(result) < 0.05
                  ? "text-white/75"
                  : result > 0
                    ? "text-green-300"
                    : "text-red-300"
              }
            >
              {Math.abs(result) < 0.05 ? "0.0" : signed(result)} HBAR
            </dd>
          </div>
        )}
        {point.flow > 0 && (
          <div className="flex items-center gap-2">
            <dt className="flex-1 text-white/75">You put in</dt>
            <dd>{fmt(point.flow)} HBAR</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
