"use client";

import { motion } from "motion/react";

const minutes = (sec) => `${Math.round(sec / 60)} min`;

function Segment({ seg, state, progress }) {
  const fill = state === "done" ? 1 : state === "active" ? progress : 0;
  return (
    <div className={`clock-seg ${state}`} style={{ flexGrow: seg.sec }}>
      <div className="clock-track">
        <motion.div className="clock-fill" initial={false} animate={{ width: `${fill * 100}%` }} transition={{ duration: 1, ease: "linear" }} />
        {state === "active" ? <motion.span className="clock-head" initial={false} animate={{ left: `${fill * 100}%` }} transition={{ duration: 1, ease: "linear" }} /> : null}
      </div>
      <div className="clock-label">
        <span className="label">{seg.label}</span>
        <span className="mono">{minutes(seg.sec)}</span>
      </div>
    </div>
  );
}

export function RoundClock({ segments, active, progress, marks }) {
  const index = segments.findIndex((s) => s.key === active);
  const stateOf = (k) => (index < 0 ? "" : k < index ? "done" : k === index ? "active" : "");
  return (
    <div className="clock">
      <div className="clock-row">
        {segments.map((seg, k) => (
          <Segment key={seg.key} seg={seg} state={stateOf(k)} progress={progress} />
        ))}
      </div>
      <div className="clock-marks mono">
        {marks.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </div>
  );
}
