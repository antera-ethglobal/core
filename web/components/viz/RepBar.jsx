"use client";

import { motion } from "motion/react";

const MAX = 1.2;
const at = (v) => `${(Math.min(v, MAX) / MAX) * 100}%`;

export function RepBar({ rep, prune = 0.2, start = 0.5 }) {
  return (
    <div className="rb" title={`track record ${rep.toFixed(2)}; starts at ${start}, below ${prune} the agent is out`}>
      <div className="rb-track">
        <motion.div className={`rb-fill ${rep < prune ? "out" : ""}`} initial={{ width: 0 }} animate={{ width: at(rep) }} transition={{ duration: 0.7, ease: [0.23, 1, 0.32, 1] }} />
        <span className="rb-tick" style={{ left: at(prune) }} />
        <span className="rb-tick start" style={{ left: at(start) }} />
      </div>
      <span className="mono-ink">{rep.toFixed(2)}</span>
    </div>
  );
}
