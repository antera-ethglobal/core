"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { extent, linear, pathOf, spread } from "../../lib/scale";
import { Tip, pointIn } from "./Tip";
import { useWidth } from "./useWidth";

const HEIGHT = 190;
const PAD = { top: 14, right: 64, bottom: 24, left: 36 };
const SERIES = [
  { key: "crowd", label: "crowd", className: "sc-crowd" },
  { key: "judge", label: "judge", className: "sc-judge" },
  { key: "final", label: "final", className: "sc-final" },
];
const BASELINE = 0.75;

function running(rows, key) {
  let sum = 0;
  let n = 0;
  return rows.map((r) => {
    if (r[key] !== null) {
      sum += r[key];
      n += 1;
    }
    return n ? sum / n : null;
  });
}

function Line({ values, x, y, className, label, labelY }) {
  const points = values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
  if (points.length === 0) return null;
  const [lx, ly] = points[points.length - 1];
  return (
    <g>
      <motion.path d={pathOf(points)} className={`sc-line ${className}`} initial={{ pathLength: 0 }} animate={{ pathLength: 1, d: pathOf(points) }} transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }} />
      <motion.circle r={4} initial={false} animate={{ cx: lx, cy: ly }} className={`sc-end ${className}`} />
      <motion.text initial={false} animate={{ x: lx + 8, y: labelY + 4 }} className="sc-label">{label} {values[values.length - 1]?.toFixed(3)}</motion.text>
    </g>
  );
}

export function ScoreChart({ rows }) {
  const [attach, width, ref] = useWidth();
  const [hover, setHover] = useState(null);
  const lines = Object.fromEntries(SERIES.map((s) => [s.key, running(rows, s.key)]));
  const all = Object.values(lines).flat().filter((v) => v !== null);
  const [lo, hi] = extent([...all, BASELINE], 0.25);
  const x = linear([0, Math.max(rows.length - 1, 1)], [PAD.left, width - PAD.right]);
  const y = linear([lo, hi], [HEIGHT - PAD.bottom, PAD.top]);
  const every = Math.max(1, Math.ceil(rows.length / ((width - PAD.left - PAD.right) / 44)));
  const ends = SERIES.map((s) => lines[s.key].at(-1));
  const labelYs = spread(ends.map((v) => (v === null || v === undefined ? -999 : y(v))), 13);
  const onMove = (e) => {
    const p = pointIn(ref.current, e);
    const i = Math.max(0, Math.min(rows.length - 1, Math.round(((p.x - PAD.left) / (width - PAD.left - PAD.right)) * (rows.length - 1))));
    setHover({ i, at: { x: x(i), y: p.y } });
  };
  return (
    <div ref={attach} className="viz" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={HEIGHT} role="img" aria-label="Running average Brier score per round for crowd, judge and final decision">
        <line x1={PAD.left} x2={width - PAD.right} y1={y(BASELINE)} y2={y(BASELINE)} className="sc-base" />
        <text x={PAD.left + 4} y={y(BASELINE) - 5} className="ff-caption">always saying 50% = 0.750</text>
        {[lo, hi].map((v) => (
          <text key={v} x={PAD.left - 6} y={y(v) + 4} textAnchor="end" className="ff-tick">{v.toFixed(2)}</text>
        ))}
        {rows.map((r, i) => (i % every === 0 || i === rows.length - 1 ? <text key={r.id} x={x(i)} y={HEIGHT - 6} textAnchor="middle" className="ff-tick">#{r.id}</text> : null))}
        {hover ? <line x1={hover.at.x} x2={hover.at.x} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="sc-cross" /> : null}
        {SERIES.map((s) => (
          <Line key={s.key} values={lines[s.key]} x={x} y={y} className={s.className} label={s.label} labelY={labelYs[SERIES.indexOf(s)]} />
        ))}
      </svg>
      <Tip at={hover?.at}>
        {hover ? (
          <>
            <div className="ink">after round #{rows[hover.i].id}</div>
            {SERIES.map((s) => (
              <div key={s.key}>{s.label}: {lines[s.key][hover.i]?.toFixed(3) ?? "—"}</div>
            ))}
            <div>this round the price went {rows[hover.i].up ? "up" : "down"}</div>
          </>
        ) : null}
      </Tip>
    </div>
  );
}
