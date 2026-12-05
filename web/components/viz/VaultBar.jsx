"use client";

import { motion } from "motion/react";

const EASE = { duration: 0.6, ease: [0.23, 1, 0.32, 1] };
const pct = (v) => `${Math.round(v * 100)}%`;

export function VaultBar({ hbar, usdcHbar, target }) {
  const total = hbar + usdcHbar || 1;
  const share = hbar / total;
  return (
    <div className="vb">
      <div className="vb-track">
        <motion.div className="vb-hbar" initial={false} animate={{ width: `${share * 100}%` }} transition={EASE} />
        <motion.div className="vb-usdc" initial={false} animate={{ width: `${(1 - share) * 100}%` }} transition={EASE} />
        {target !== null && target !== undefined ? (
          <motion.div className="vb-target" initial={false} animate={{ left: `${target * 100}%` }} transition={EASE}>
            <span className="mono">target {pct(target)}</span>
          </motion.div>
        ) : null}
      </div>
      <div className="vb-legend mono">
        <span><i className="vb-key hbar" />HBAR {pct(share)} · {hbar.toFixed(2)}</span>
        <span><i className="vb-key usdc" />USDC {pct(1 - share)} · worth {usdcHbar.toFixed(2)} HBAR</span>
      </div>
    </div>
  );
}
