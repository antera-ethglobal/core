"use client";

import { extent, linear, pathOf, spread } from "../../lib/scale";
import { useWidth } from "./useWidth";

const HEIGHT = 230;
const PAD = { top: 14, right: 132, bottom: 52, left: 36 };
const LABEL_GAP = 13;

const day = (t) => new Date(t * 1000).toLocaleDateString("en", { month: "short", day: "numeric" });
const classOf = (end, start) => (end >= start ? "sc-final" : "sc-crowd");

export function RepPaths({ points, start = 0.5, prune = 0.2 }) {
  const [attach, width] = useWidth();
  const keys = Object.keys(points[0]).filter((k) => k !== "t");
  const [lo, hi] = extent([...points.flatMap((p) => keys.map((k) => p[k])), start, prune], 0.08);
  const x = linear([points[0].t, points[points.length - 1].t], [PAD.left, width - PAD.right]);
  const y = linear([lo, hi], [HEIGHT - PAD.bottom, PAD.top]);
  const last = points[points.length - 1];
  const labelYs = spread(keys.map((k) => y(last[k])), LABEL_GAP);
  return (
    <div ref={attach} className="viz">
      <svg width={width} height={HEIGHT} role="img" aria-label="Track record of each agent over the replayed rounds">
        {[start, prune].map((level) => (
          <line key={level} x1={PAD.left} x2={width - PAD.right} y1={y(level)} y2={y(level)} className="sc-base" />
        ))}
        {[lo, hi].map((v) => (
          <text key={v} x={PAD.left - 6} y={y(v) + 4} textAnchor="end" className="ff-tick">{v.toFixed(2)}</text>
        ))}
        <text x={PAD.left} y={HEIGHT - PAD.bottom + 16} className="ff-tick">{day(points[0].t)}</text>
        <text x={width - PAD.right} y={HEIGHT - PAD.bottom + 16} textAnchor="end" className="ff-tick">{day(last.t)}</text>
        {keys.map((k, i) => (
          <g key={k}>
            <path d={pathOf(points.map((p) => [x(p.t), y(p[k])]))} className={`sc-line ${classOf(last[k], start)}`} />
            <text x={width - PAD.right + 8} y={labelYs[i] + 4} className="sc-label">{k} {last[k].toFixed(2)}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
