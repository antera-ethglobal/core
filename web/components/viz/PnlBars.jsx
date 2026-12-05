"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { linear } from "../../lib/scale";
import { Tip, pointIn } from "./Tip";
import { useWidth } from "./useWidth";

const HEIGHT = 96;
const AXIS = 44;
const GAP = 2;
const MAX_BAND = 36;
const FLAT = 0.0005;

const kindOf = (pnl) => (Math.abs(pnl) < FLAT ? "pb-flat" : pnl > 0 ? "pb-up" : "pb-down");
const signed = (v, digits) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`;

function Bar({ r, i, band, y, dim }) {
  const flat = Math.abs(r.pnl) < FLAT;
  const top = flat ? y(0) - 1 : Math.min(y(0), y(r.pnl));
  const height = flat ? 2 : Math.max(2, Math.abs(y(r.pnl) - y(0)));
  return (
    <motion.rect
      x={AXIS + i * band + GAP / 2}
      width={Math.max(2, band - GAP)}
      rx={Math.min(3, band / 4)}
      initial={{ y: y(0), height: 0 }}
      animate={{ y: top, height, opacity: dim ? 0.4 : 1 }}
      transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
      className={kindOf(r.pnl)}
    />
  );
}

export function PnlBars({ rows }) {
  const [attach, width, ref] = useWidth();
  const [hover, setHover] = useState(null);
  const top = Math.max(...rows.map((r) => Math.abs(r.pnl)), 0.01);
  const y = linear([-top, top], [HEIGHT - 6, 6]);
  const band = Math.min(MAX_BAND, (width - AXIS) / Math.max(rows.length, 1));
  const onMove = (e) => {
    const i = Math.floor((pointIn(ref.current, e).x - AXIS) / band);
    setHover(i >= 0 && i < rows.length ? { i, at: { x: AXIS + (i + 0.5) * band, y: y(rows[i].pnl) } } : null);
  };
  return (
    <div ref={attach} className="viz" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      {rows.length === 0 ? (
        <div className="inset mono">Bars appear after the first settled round.</div>
      ) : (
        <svg width={width} height={HEIGHT} role="img" aria-label="Vault result against holding, per round">
          <text x={AXIS - 8} y={y(top) + 4} textAnchor="end" className="ff-tick">{signed(top, 3)}</text>
          <text x={AXIS - 8} y={y(0) + 4} textAnchor="end" className="ff-tick">0</text>
          <text x={AXIS - 8} y={y(-top) + 4} textAnchor="end" className="ff-tick">{signed(-top, 3)}</text>
          <line x1={AXIS} x2={AXIS + rows.length * band} y1={y(0)} y2={y(0)} className="sc-base" />
          {rows.map((r, i) => (
            <Bar key={r.id} r={r} i={i} band={band} y={y} dim={hover && hover.i !== i} />
          ))}
        </svg>
      )}
      <Tip at={hover?.at}>
        {hover ? (
          <>
            <div className="ink">round #{rows[hover.i].id}</div>
            <div>{signed(rows[hover.i].pnl, 4)} HBAR vs holding</div>
            <div>{rows[hover.i].note}</div>
          </>
        ) : null}
      </Tip>
    </div>
  );
}
