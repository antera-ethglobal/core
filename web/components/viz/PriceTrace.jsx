"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { extent, linear, pathOf } from "../../lib/scale";
import { Tip, pointIn } from "./Tip";
import { useWidth } from "./useWidth";

const PAD = { top: 22, right: 80, bottom: 22, left: 8 };
const clockOf = (t, absolute, now) => (absolute ? new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : `${Math.round((t - now) / 60)} min`);

function Window({ hold, x, y, last, width, height }) {
  if (!hold) return null;
  const above = last.price > hold.entry;
  const x0 = x(hold.from);
  const x1 = Math.min(x(hold.to), x(last.t));
  return (
    <g>
      <rect x={x0} y={PAD.top} width={Math.max(0, x(hold.to) - x0)} height={height - PAD.top - PAD.bottom} className="pt-window" />
      <motion.line initial={false} animate={{ x1: x0, x2: x(hold.to), y1: y(hold.entry), y2: y(hold.entry) }} className="pt-entry" />
      <text x={width - 4} y={PAD.top - 4} textAnchor="end" className="ff-caption">round #{hold.id}: above the dashed entry price at the end?</text>
      <motion.text initial={false} animate={{ x: x1 + 8, y: y(last.price) - 8 }} className={`pt-verdict ${above ? "up" : "down"}`}>
        {above ? "above entry" : "below entry"}
      </motion.text>
    </g>
  );
}

export function PriceTrace({ points, hold, absolute = true, height = 170 }) {
  const [attach, width, ref] = useWidth();
  const [hover, setHover] = useState(null);
  if (points.length < 2) {
    return (
      <div ref={attach} className="viz">
        <div className="inset mono">Waiting for price updates…</div>
      </div>
    );
  }
  const last = points[points.length - 1];
  const t1 = Math.max(last.t, hold?.to ?? 0);
  const x = linear([points[0].t, t1], [PAD.left, width - PAD.right]);
  const y = linear(extent([...points.map((p) => p.price), ...(hold ? [hold.entry] : [])], 0.15), [height - PAD.bottom, PAD.top]);
  const d = pathOf(points.map((p) => [x(p.t), y(p.price)]));
  const onMove = (e) => {
    const px = pointIn(ref.current, e).x;
    const near = points.reduce((best, p) => (Math.abs(x(p.t) - px) < Math.abs(x(best.t) - px) ? p : best), points[0]);
    setHover({ p: near, at: { x: x(near.t), y: y(near.price) } });
  };
  return (
    <div ref={attach} className="viz" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label="HBAR/USD price from Chainlink with the current round's entry price">
        <Window hold={hold} x={x} y={y} last={last} width={width} height={height} />
        <motion.path d={d} initial={{ pathLength: 0 }} animate={{ pathLength: 1, d }} transition={{ duration: 0.8, ease: [0.23, 1, 0.32, 1] }} className="pt-line" />
        <motion.circle r={4} initial={false} animate={{ cx: x(last.t), cy: y(last.price) }} className="pt-now" />
        <text x={PAD.left} y={height - 6} className="ff-tick">{clockOf(points[0].t, absolute, last.t)}</text>
        <text x={x(last.t)} y={height - 6} textAnchor="middle" className="ff-tick">now</text>
        {hover ? <circle cx={hover.at.x} cy={hover.at.y} r={3} className="pt-hover" /> : null}
      </svg>
      <Tip at={hover?.at}>
        {hover ? (
          <>
            <div className="ink">${hover.p.price.toFixed(5)}</div>
            <div>{clockOf(hover.p.t, absolute, last.t)}</div>
          </>
        ) : null}
      </Tip>
    </div>
  );
}
