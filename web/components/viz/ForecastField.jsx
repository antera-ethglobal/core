"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { linear } from "../../lib/scale";
import { Tip, pointIn } from "./Tip";
import { useWidth } from "./useWidth";

const LEFT = 76;
const RIGHT = 18;
const ROW = 30;
const TOP = 26;
const GROUP = 64;
const SPRING = { type: "spring", stiffness: 90, damping: 16 };
const pct = (v) => `${Math.round(v * 100)}%`;

function Zone({ x, height, threshold, wide }) {
  const from = x(1 - threshold);
  return (
    <g>
      <rect x={from} y={TOP - 8} width={x(threshold) - from} height={height} className="ff-zone" />
      <text x={(from + x(threshold)) / 2} y={TOP - 12} className="ff-caption" textAnchor="middle">back to 50/50</text>
      <text x={x(0)} y={TOP - 12} className="ff-caption">{wide ? "← vault sells HBAR" : "← sell"}</text>
      <text x={x(1)} y={TOP - 12} className="ff-caption" textAnchor="end">{wide ? "vault buys HBAR →" : "buy →"}</text>
    </g>
  );
}

function Dot({ row, y, x, radius, onHover }) {
  const sealed = row.prob === null;
  return (
    <g onMouseEnter={(e) => onHover(row, e)} onMouseLeave={() => onHover(null)} style={{ cursor: "default" }}>
      <line x1={x(0)} x2={x(1)} y1={y} y2={y} className="ff-lane" />
      <text x={LEFT - 10} y={y + 4} textAnchor="end" className="ff-name">{row.name}</text>
      <motion.circle
        cy={y}
        r={radius}
        initial={{ cx: x(0.5), opacity: 0 }}
        animate={{ cx: x(sealed ? 0.5 : row.prob), opacity: sealed ? [0.35, 0.8, 0.35] : 1 }}
        transition={sealed ? { cx: SPRING, opacity: { duration: 2, repeat: Infinity } } : SPRING}
        className={sealed ? "ff-dot sealed" : "ff-dot"}
      />
      <rect x={LEFT} y={y - ROW / 2} width={x(1) - LEFT} height={ROW} fill="transparent" />
    </g>
  );
}

function Marker({ value, x, top, bottom, label, labelY, kind }) {
  if (value === null || value === undefined) return null;
  return (
    <g>
      <motion.line initial={false} animate={{ x1: x(value), x2: x(value) }} y1={top} y2={bottom} transition={SPRING} className={`ff-marker ${kind}`} />
      <motion.text initial={false} animate={{ x: x(value) }} y={labelY} transition={SPRING} textAnchor="middle" className={`ff-mlabel ${kind}`}>
        {label} {pct(value)}
      </motion.text>
    </g>
  );
}

export function ForecastField({ rows, crowd, judge, final, threshold = 0.55, crowdLabel = "crowd" }) {
  const [attach, width, ref] = useWidth();
  const [hover, setHover] = useState(null);
  const x = linear([0, 1], [LEFT, width - RIGHT]);
  const lanesEnd = TOP + rows.length * ROW;
  const height = lanesEnd + GROUP;
  const maxWeight = Math.max(...rows.map((r) => r.weight), 1e-9);
  const radiusOf = (r) => 4 + 7 * Math.sqrt(r.weight / maxWeight);
  const onHover = (row, e) => setHover(row ? { row, at: pointIn(ref.current, e) } : null);
  const share = (r) => r.weight / rows.reduce((a, b) => a + b.weight, 0);
  return (
    <div ref={attach} className="viz">
      <svg width={width} height={height} role="img" aria-label="Each agent's forecast, sized by bond × track record, with the group view">
        <Zone x={x} height={lanesEnd - TOP + 16} threshold={threshold} wide={width > 520} />
        {rows.map((row, i) => (
          <Dot key={row.name} row={row} y={TOP + i * ROW + ROW / 2} x={x} radius={radiusOf(row)} onHover={onHover} />
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <text key={v} x={x(v)} y={lanesEnd + 14} textAnchor="middle" className="ff-tick">{pct(v)}</text>
        ))}
        <Marker value={crowd} x={x} top={TOP - 4} bottom={lanesEnd + 22} label={crowdLabel} labelY={lanesEnd + 34} kind="crowd" />
        <Marker value={judge} x={x} top={TOP - 4} bottom={lanesEnd + 36} label="judge" labelY={lanesEnd + 48} kind="judge" />
        <Marker value={final} x={x} top={TOP - 4} bottom={lanesEnd + 50} label="final" labelY={lanesEnd + 62} kind="final" />
      </svg>
      <Tip at={hover?.at}>
        {hover ? (
          <>
            <div className="ink">{hover.row.name}</div>
            <div>{hover.row.prob === null ? "sealed, hidden until reveal" : `${pct(hover.row.prob)} chance of a rise`}</div>
            <div>bond {hover.row.bond.toFixed(1)} HBAR × record {hover.row.rep.toFixed(2)}</div>
            <div>{pct(share(hover.row))} of the group's weight</div>
          </>
        ) : null}
      </Tip>
    </div>
  );
}
