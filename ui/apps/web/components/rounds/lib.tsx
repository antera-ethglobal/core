"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowRightUpLine } from "@repo/ui/icons";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Forecaster, judge, type Phase, pastRounds, phaseStart, round } from "./mock";
import { current, priceIn, priceRangeOf, projectedIn, stateAt, timeAt, weightIn } from "./round";


export { after, hashOf, revealTime, sealedAt } from "./round";

export const timeOf = (minutes: number) => timeAt(current.opensAt, minutes);

export const usd = (x: number) => `$${x.toFixed(5)}`;
export const signed = (x: number, digits = 1) =>
  `${x >= 0 ? "+" : "−"}${Math.abs(x).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
export const signedPct = (x: number, digits = 2) => `${signed(x * 100, digits)}%`;

export type Status = "sealed" | "revealed" | "missed";

export function statusOf(f: Forecaster, phase: Phase): Status {
  if (phase === "Seal") return "sealed";
  if (phase === "Reveal") return f.early && f.p !== null ? "revealed" : "sealed";
  return f.p === null ? "missed" : "revealed";
}

export const weightOf = (f: Forecaster, phase: Phase) => weightIn(current, f, phase);

export const projected = (outcome: 0 | 1) => projectedIn(current, outcome);

export const judgeCap = 15 * judge.record;
export const totalBond = current.forecasters.reduce((sum, f) => sum + f.bond, 0);

export const liveRound = (phase: Phase) => stateAt(current, phase);

export const priceAt = (t: number) => priceIn(current, t);

export const priceMin = priceRangeOf(current).min;
export const priceMax = priceRangeOf(current).max;

export function phaseEnd(phase: Phase) {
  if (phase === "Seal") return phaseStart.Reveal;
  if (phase === "Reveal") return phaseStart.Judge;
  if (phase === "Judge") return phaseStart.Decide;
  if (phase === "Wait") return phaseStart.Settle;
  return null;
}

export function phaseSentence(phase: Phase) {
  switch (phase) {
    case "Seal":
      return "Agents are sending sealed forecasts, each with a bond. Nobody can see them until Reveal opens at 14:04.";
    case "Reveal":
      return "Agents are opening their sealed forecasts. An agent that hasn't revealed by 14:07 loses its bond to the vault.";
    case "Judge":
      return `The judge is reading every revealed forecast and track record. It may move the crowd by at most ${judgeCap.toFixed(1)} points.`;
    case "Decide":
      return "The final decision is in. The vault is trading toward its target on SaucerSwap, and the entry price is fixed.";
    case "Wait":
      return "The vault holds its position. At 14:24 Chainlink's price against the entry decides higher or lower.";
    case "Settle":
      return `HBAR ended higher. Every bond comes back by its score, and round ${(round.n + 1).toLocaleString("en-US")} is already sealing.`;
  }
}

export const pastCalls = pastRounds.map((r) => ({
  ...r,
  right: r.crowd === 0.5 ? null : r.crowd > 0.5 === (r.outcome === "Higher"),
}));

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function HcsLink({
  children = "HCS record",
  href = judge.hcs,
  className,
}: {
  children?: ReactNode;
  href?: string;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center gap-0.5 text-fg-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg hover:decoration-fg-muted",
        className,
      )}
    >
      {children}
      <RiArrowRightUpLine className="size-3.5" />
    </a>
  );
}

export function Hint({
  label,
  children,
  side = "top",
  align = "center",
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  className?: string;
}) {
  return (
    <span className={cn("group/hint relative inline-flex", className)} tabIndex={0}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-30 hidden w-max max-w-64 rounded-md bg-neutral-800 px-2.5 py-1.5 text-left type-caption font-normal tracking-normal text-white normal-case shadow-lg group-hover/hint:block group-focus/hint:block",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          align === "center" && "left-1/2 -translate-x-1/2",
          align === "start" && "left-0",
          align === "end" && "right-0",
        )}
      >
        {label}
      </span>
    </span>
  );
}
