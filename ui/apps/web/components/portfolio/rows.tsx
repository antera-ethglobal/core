"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowRightLine } from "@repo/ui/icons";
import Link from "next/link";
import type { ReactNode } from "react";
import { Hint, signed } from "@/components/rounds/lib";
import { round } from "@/components/rounds/mock";
import { fmt, n, pct, tone } from "@/components/vault/format";
import { Swatch, sources } from "./chart";
import { agentHref, type Portfolio, revealCloses, revealOpens } from "./mock";

const roundName = `Round ${n(round.n)}`;

export function Rows({
  portfolio,
  gains,
  since,
}: {
  portfolio: Portfolio | null;
  gains: { vault: number; backings: number; forecasts: number } | null;
  since: string;
}) {
  const p = portfolio;
  const live = p?.forecasts.live;
  return (
    <section aria-label="By source" className="flex flex-col border-t border-border">
      <Row
        source={0}
        detail={
          p ? (
            <>
              {fmt(p.vault.shares, 2)} shares · {pct(p.vault.ofVault, 2)} of the vault
            </>
          ) : (
            "No share yet"
          )
        }
        value={p?.vault.value}
        gain={gains?.vault}
        since={since}
        href="/app/vault"
        action="Deposit or withdraw"
      />
      <Row
        source={1}
        detail={
          p ? (
            <span className="flex flex-wrap gap-x-3">
              {p.backing.map((b) => (
                <Hint
                  key={b.name}
                  label={
                    <>
                      You put in {fmt(b.putIn)} HBAR; it is {fmt(b.value)} HBAR now (
                      {signed(b.gain)}).
                      {b.change !== 0 &&
                        ` ${signed(b.change)} of that is ${roundName.toLowerCase()}${p.phase === "Settle" ? "" : " if it ended now"}.`}
                    </>
                  }
                >
                  <Link
                    href={agentHref(b.name)}
                    className="underline decoration-border-strong decoration-dotted underline-offset-2 transition-colors hover:text-fg"
                  >
                    {b.name} {fmt(b.value)}
                  </Link>
                </Hint>
              ))}
            </span>
          ) : (
            "No backings yet"
          )
        }
        value={p?.backingValue}
        gain={gains?.backings}
        since={since}
        href="/app/agents"
        action="Back an agent"
      />
      <Row
        source={2}
        detail={
          live
            ? {
                sealed: `${roundName}: ${live.bond} HBAR sealed, reveal opens at ${revealOpens}`,
                "to reveal": `${roundName}: ${live.bond} HBAR sealed, reveal by ${revealCloses}`,
                revealed: `${roundName}: revealed ${pct(live.p, 0)}, ${live.bond} HBAR bond`,
                projected: `${roundName}: ${pct(live.p, 0)} would pay back ${fmt(live.paidBack)} HBAR if it ended now`,
                settled: `${roundName}: ${pct(live.p, 0)} paid back ${fmt(live.paidBack)} HBAR`,
              }[live.status]
            : "No forecasts yet"
        }
        value={p?.forecasts.bondOut}
        gain={gains?.forecasts}
        since={since}
        href="/app/rounds"
        action="Forecast a round"
      />
    </section>
  );
}

function Row({
  source,
  detail,
  value,
  gain,
  since,
  href,
  action,
}: {
  source: number;
  detail: ReactNode;
  value: number | undefined;
  gain: number | undefined;
  since: string;
  href: string;
  action: string;
}) {
  const s = sources[source]!;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 border-b border-border py-3.5 md:grid-cols-[9.5rem_minmax(0,1fr)_9rem_10.5rem]">
      <span className="flex items-center gap-2 type-body-sm text-fg-muted">
        <Swatch className={s.swatch} />
        {s.label}
      </span>
      <div className="order-last col-span-2 min-w-0 type-caption text-fg-muted tabular-nums md:order-none md:col-span-1">
        {detail}
      </div>
      <div className="flex flex-col items-end text-right tabular-nums">
        <span className={cn("type-body font-medium", value === undefined && "text-fg-muted")}>
          {value === undefined ? "–" : `${fmt(value)} HBAR`}
        </span>
        {gain !== undefined && (
          <span className="type-caption text-fg-muted">
            <span className={Math.abs(gain) < 0.05 ? undefined : tone(gain)}>
              {Math.abs(gain) < 0.05 ? "0.0" : signed(gain)}
            </span>{" "}
            {since}
          </span>
        )}
      </div>
      <Link
        href={href}
        className="order-last col-span-2 inline-flex items-center gap-1 justify-self-start type-caption text-fg-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg hover:decoration-fg-muted md:order-none md:col-span-1 md:justify-self-end"
      >
        {action}
        <RiArrowRightLine className="size-3.5" />
      </Link>
    </div>
  );
}
