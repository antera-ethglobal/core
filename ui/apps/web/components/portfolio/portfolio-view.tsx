"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { RiHistoryLine } from "@repo/ui/icons";
import { TextMorph } from "@repo/ui/text-morph";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { signed, signedPct } from "@/components/rounds/lib";
import { type Phase, round } from "@/components/rounds/mock";
import { PhaseBar } from "@/components/rounds/phase-bar";
import { dollars, fmt, tone } from "@/components/vault/format";
import { ActivitySheet } from "./activity";
import { Legend, RangeButtons, ValueChart } from "./chart";
import { activityOf, gainOver, portfolioAt, pointsFor, type Range, ranges, visitor } from "./mock";
import { RevealLine } from "./reveal";
import { Rows } from "./rows";

const link =
  "text-fg-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg hover:decoration-fg-muted";

export function PortfolioView({
  initialPhase,
  initialEmpty,
}: {
  initialPhase: Phase;
  initialEmpty: boolean;
}) {
  const [phase, setPhase] = useState(initialPhase);
  const [empty, setEmpty] = useState(initialEmpty);
  const [range, setRange] = useState<Range>("all");
  const [revealed, setRevealed] = useState(false);
  const [sheet, setSheet] = useState(false);

  const portfolio = useMemo(() => portfolioAt(phase, revealed), [phase, revealed]);
  const points = useMemo(() => pointsFor(range, portfolio), [range, portfolio]);
  const gain = gainOver(points);
  const since = ranges.find((r) => r.id === range)!.since;
  const projecting = portfolio.forecasts.live.status === "projected";
  const onRevealed = useCallback(() => setRevealed(true), []);

  return (
    <div className="flex flex-col px-6 pt-1 pb-28">
      <section aria-labelledby="portfolio-total" className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="portfolio-total" className="type-heading-sm">
            Your money in Antera
          </h2>
          {!empty && (
            <Button
              size="sm"
              variant="secondary"
              startIcon={<RiHistoryLine />}
              onClick={() => setSheet(true)}
            >
              All activity
            </Button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 tabular-nums">
          <div className="flex flex-col gap-1">
            <span className="flex items-baseline gap-1.5 type-heading-lg leading-none">
              <TextMorph>{fmt(empty ? 0 : portfolio.total)}</TextMorph>
              <span className="type-body-sm text-fg-muted">HBAR</span>
            </span>
            <span className="type-caption text-fg-muted">
              {empty
                ? "Nothing in Antera yet"
                : `${dollars(portfolio.total * portfolio.price)} at $${portfolio.price.toFixed(5)}`}
            </span>
          </div>
          {!empty && (
            <div className="flex flex-col items-end gap-1">
              <span
                className={cn(
                  "flex items-baseline gap-1.5 type-heading-lg leading-none",
                  tone(gain.total),
                )}
              >
                <TextMorph>{signed(gain.total)}</TextMorph>
                <span className="type-body-sm text-fg-muted">HBAR</span>
              </span>
              <span className="type-caption text-fg-muted">
                <span className={tone(gain.total)}>{signedPct(gain.pct, 1)}</span> {since}
                {projecting && `, if round ${round.n.toLocaleString("en-US")} ended now`}
              </span>
            </div>
          )}
        </div>

        {empty ? (
          <EmptyChart />
        ) : (
          <>
            <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <Legend />
              <RangeButtons range={range} onChange={setRange} />
            </div>
            <ValueChart points={points} range={range} />
          </>
        )}
      </section>

      <div className="mt-6">
        {!empty && phase === "Reveal" && <RevealLine revealed={revealed} onRevealed={onRevealed} />}
        <Rows portfolio={empty ? null : portfolio} gains={empty ? null : gain.by} since={since} />
      </div>

      <p className="mt-6 type-caption text-fg-muted">
        How the money moves is in the docs:{" "}
        <Link href="/docs/bonds-and-payouts" className={link}>
          Bonds and payouts
        </Link>{" "}
        and{" "}
        <Link href="/docs/profit-and-first-loss" className={link}>
          Profit and first loss
        </Link>
        .
      </p>

      {!empty && (
        <ActivitySheet open={sheet} onOpenChange={setSheet} items={activityOf(portfolio)} />
      )}

      <PhaseBar phase={phase} onChange={setPhase} />
      <EmptyToggle empty={empty} onChange={setEmpty} />
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="mt-6 flex h-44 flex-col items-center justify-center gap-1 px-6 text-center sm:h-52">
      <p className="type-body-sm text-fg">Nothing here yet</p>
      <p className="max-w-sm type-caption text-pretty text-fg-muted">
        Your value shows here, split by source, once you deposit into the vault, back an agent or
        forecast a round.
      </p>
    </div>
  );
}

function EmptyToggle({ empty, onChange }: { empty: boolean; onChange: (empty: boolean) => void }) {
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <button
      type="button"
      onClick={() => {
        onChange(!empty);
        const url = new URL(window.location.href);
        if (empty) url.searchParams.delete("empty");
        else url.searchParams.set("empty", "1");
        window.history.replaceState(null, "", url);
      }}
      className="fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-neutral-800 px-2.5 py-1.5 font-mono text-xs text-white shadow-lg hover:bg-neutral-700"
    >
      {empty ? "Visitor: empty" : `Visitor: ${visitor.name}`}
    </button>
  );
}
