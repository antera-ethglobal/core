import type { State } from "../../lib/live";

export const phases = ["Seal", "Reveal", "Judge", "Decide", "Wait", "Settle"] as const;
export type Phase = (typeof phases)[number];
export type Stage = { key: Phase | "Asleep"; until: number };

export function stageOf(s: State, now: number): Stage {
  if (s.phase === 0) return { key: "Asleep", until: 0 };
  if (s.phase === 1) {
    if (now < s.commitEnd) return { key: "Seal", until: s.commitEnd };
    if (now < s.revealEnd) return { key: "Reveal", until: s.revealEnd };
    if (now < s.decideAt) return { key: "Judge", until: s.decideAt };
    return { key: "Decide", until: 0 };
  }
  if (s.phase === 2) return now < s.settleAfter ? { key: "Wait", until: s.settleAfter } : { key: "Settle", until: 0 };
  return { key: s.running ? "Seal" : "Asleep", until: 0 };
}
