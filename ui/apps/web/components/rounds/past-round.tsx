"use client";

import { roundLength } from "./mock";
import { pastRound } from "./past";
import { RoundsView } from "./rounds-view";

export function PastRound({ n }: { n: number }) {
  const past = pastRound(n);
  if (!past) return null;
  return <RoundsView phase="Settle" now={roundLength} left="0:00" past={past} />;
}
