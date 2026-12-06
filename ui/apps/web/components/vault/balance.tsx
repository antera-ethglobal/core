"use client";

import { cn } from "@repo/ui/cn";
import { TextMorph } from "@repo/ui/text-morph";
import { type Phase, round, trade } from "@/components/rounds/mock";
import { dollars, fmt, n, pct, signedPct, tone } from "./format";
import { decideAt, liveResult, opensAgainAt, type Vault } from "./mock";
import styles from "./vault.module.css";

const at = (x: number) => `${(x * 100).toFixed(3)}%`;

export function Balance({ phase, vault }: { phase: Phase; vault: Vault }) {
  const { mix, target } = vault;
  const result = liveResult(phase);
  const ahead = target !== null && Math.abs(target - mix) > 0.004;
  const toward = target !== null && target > mix ? "right" : "left";

  return (
    <section aria-labelledby="vault-balance" className="flex min-w-0 flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="vault-balance" className="type-heading-sm">
          What the vault holds
        </h2>
        <span className="type-caption text-fg-muted tabular-nums">
          Round {n(round.n)} ·{" "}
          {target === null ? `target at ${decideAt}` : `target ${pct(target, 0)} HBAR`}
        </span>
      </div>

      <div className="mt-5 flex items-end justify-between gap-6 tabular-nums">
        <div className="flex flex-col gap-1">
          <span className="flex items-baseline gap-1.5 type-heading-lg leading-none">
            <TextMorph>{pct(mix)}</TextMorph>
            <span className="type-body-sm text-fg-muted">HBAR</span>
          </span>
          <span className="type-caption text-fg-muted">{fmt(vault.hbar)} HBAR</span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="flex items-baseline gap-1.5 type-heading-lg leading-none">
            <TextMorph>{pct(1 - mix)}</TextMorph>
            <span className="type-body-sm text-fg-muted">USDC</span>
          </span>
          <span className="type-caption text-fg-muted">{dollars(vault.usdc)} USDC</span>
        </div>
      </div>

      <div
        role="img"
        aria-label={`The vault is ${pct(mix)} HBAR and ${pct(1 - mix)} USDC, on a scale where it stays between 25% and 75% HBAR.${target === null ? "" : ` This round's target is ${pct(target, 0)} HBAR.`}`}
        className="relative mt-4 h-[6.5rem] select-none"
      >
        <div className="absolute inset-x-0 top-6 h-9 overflow-hidden rounded-full bg-neutral-200">
          <div
            style={{ width: at(mix) }}
            className="absolute inset-y-0 left-0 bg-rose-300 motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]"
          />
          <div
            className={cn(styles.hatch, "absolute inset-y-0 left-0 w-1/4 border-r border-white/70")}
          />
          <div
            className={cn(
              styles.hatch,
              "absolute inset-y-0 right-0 w-1/4 border-l border-white/70",
            )}
          />
          <span className="absolute top-1/2 left-3.5 -translate-y-1/2 type-caption font-medium text-rose-800">
            HBAR
          </span>
          <span className="absolute top-1/2 right-3.5 -translate-y-1/2 type-caption font-medium text-fg-muted">
            USDC
          </span>
          {ahead && (
            <div
              aria-hidden
              style={{
                left: at(Math.min(mix, target!)),
                width: at(Math.abs(target! - mix)),
              }}
              className="absolute top-1/2 flex h-3 -translate-y-1/2 items-center"
            >
              <span className="h-px flex-1 border-t border-dashed border-rose-800/60" />
              <svg
                viewBox="0 0 6 8"
                className={cn(
                  "absolute h-2 w-1.5 fill-rose-800/70",
                  toward === "right" ? "right-1" : "left-1 rotate-180",
                )}
              >
                <path d="M0 0L6 4L0 8Z" />
              </svg>
            </div>
          )}
          <div
            style={{ left: at(mix) }}
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-fg motion-safe:transition-[left] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]"
          />
        </div>

        <div
          aria-hidden
          style={{ left: target === null ? "50%" : at(target) }}
          className={cn(
            "absolute top-0 flex h-[3.75rem] -translate-x-1/2 flex-col items-center motion-safe:transition-[left,opacity] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]",
            target === null && "opacity-0",
          )}
        >
          <span className="type-caption font-medium whitespace-nowrap text-accent tabular-nums">
            Target {target === null ? "" : pct(target, 0)}
          </span>
          <span className="mt-1 w-0.5 flex-1 rounded-full bg-accent ring-2 ring-white/70" />
        </div>

        <div
          style={{ left: at(mix) }}
          className="absolute top-[4.25rem] -translate-x-1/2 type-caption whitespace-nowrap text-fg tabular-nums motion-safe:transition-[left] motion-safe:duration-700"
        >
          <span className="font-medium">Now</span>
          {vault.traded && (
            <span className="text-fg-muted">
              {" "}
              · {trade.side.toLowerCase()} {fmt(trade.hbar)} HBAR
            </span>
          )}
          {phase === "Decide" && <span className="text-fg-muted"> · trading</span>}
        </div>

        <div aria-hidden className="absolute inset-x-0 bottom-0 h-4">
          {[0.25, 0.5, 0.75].map((x) => (
            <span
              key={x}
              style={{ left: at(x) }}
              className="absolute -translate-x-1/2 type-caption text-fg-muted/70 tabular-nums"
            >
              {x * 100}%
            </span>
          ))}
        </div>
      </div>

      <p className="mt-4 type-body-sm text-pretty text-fg-muted">
        {phase === "Decide" ? (
          <>The final decision sets the target. The contract trades toward it on SaucerSwap.</>
        ) : phase === "Wait" ? (
          <>
            {trade.side} {fmt(trade.hbar)} HBAR at {decideAt}; the vault holds until {opensAgainAt}.
            If the round ended now:{" "}
            <span className={cn("tabular-nums", tone(result!.pct))}>{signedPct(result!.pct)}</span>{" "}
            against holding.
          </>
        ) : phase === "Settle" ? (
          <>
            Round {n(round.n)} settled at {opensAgainAt}:{" "}
            <span className={cn("tabular-nums", tone(result!.pct))}>{signedPct(result!.pct)}</span>{" "}
            against holding. The next target comes at the next Decide.
          </>
        ) : (
          <>The vault holds still until Decide at {decideAt}, when this round sets its target.</>
        )}
      </p>
    </section>
  );
}
