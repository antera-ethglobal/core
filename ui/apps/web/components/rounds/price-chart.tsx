"use client";

import { useEffect, useState } from "react";
import { fetchPrices, type PricePoint } from "../../lib/live";
import { hm, useWidth } from "./lib";

export function PriceChart({ entry, height = 104 }: { entry: number | null; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [points, setPoints] = useState<PricePoint[]>([]);

  useEffect(() => {
    const load = () => fetchPrices(30).then(setPoints).catch(() => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  const values = [...points.map((p) => p.price), ...(entry ? [entry] : [])];
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const first = points[0]?.t ?? 0;
  const last = points.at(-1);
  const x = (t: number) => ((t - first) / (((last?.t ?? 1) - first) || 1)) * (width - 4) + 2;
  const y = (p: number) => height - 6 - ((p - low) / span) * (height - 12);

  return (
    <div ref={ref} className="relative min-h-[122px]">
      {width > 0 && last && (
        <svg width={width} height={height + 18} className="block" role="img" aria-label="Chainlink HBAR/USD">
          <line x1={0} x2={width} y1={height} y2={height} className="stroke-border" />
          {entry && <line x1={0} x2={width} y1={y(entry)} y2={y(entry)} className="stroke-neutral-600" strokeDasharray="4 3" />}
          <path
            d={points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.price).toFixed(1)}`).join("")}
            fill="none"
            className="stroke-neutral-800"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <circle cx={x(last.t)} cy={y(last.price)} r={3} className="fill-neutral-800 stroke-surface" strokeWidth={1.5} />
          <text x={0} y={height + 13} className="fill-fg-muted text-[10px] tabular-nums">{hm(first)}</text>
          <text x={width} y={height + 13} textAnchor="end" className="fill-fg-muted text-[10px] tabular-nums">{hm(last.t)}</text>
        </svg>
      )}
    </div>
  );
}
