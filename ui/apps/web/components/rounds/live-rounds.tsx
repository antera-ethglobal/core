"use client";

import { useEffect, useState } from "react";
import { phaseEnd } from "./lib";
import { nowIn, type Phase } from "./mock";
import { PhaseBar } from "./phase-bar";
import { RoundsView } from "./rounds-view";

function useTick() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function LiveRounds({ initialPhase }: { initialPhase: Phase }) {
  const [phase, setPhase] = useState(initialPhase);
  const [enteredAt, setEnteredAt] = useState(() => Date.now());
  const tick = useTick();

  const end = phaseEnd(phase);
  const elapsed = Math.max(0, (tick - enteredAt) / 1000);
  const now = end === null ? nowIn[phase] : Math.min(end, nowIn[phase] + elapsed / 60);
  const s = Math.max(0, Math.round(((end ?? now) - now) * 60));
  const left = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <>
      <RoundsView phase={phase} now={now} left={left} />
      <PhaseBar
        phase={phase}
        onChange={(p) => {
          setPhase(p);
          setEnteredAt(Date.now());
        }}
      />
    </>
  );
}
