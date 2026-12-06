"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowDownLine, RiArrowUpLine } from "@repo/ui/icons";
import { SheetBody, SheetHeader, SheetTitle } from "@repo/ui/sheet";
import Link from "next/link";
import type { ReactNode } from "react";
import { Hint, signed } from "@/components/rounds/lib";
import { hbar, overview, pct } from "@/components/rounds/mock";
import { type Agent, nextRound } from "./mock";
import { ByHand, money, n, record, Sparkline } from "./parts";

export function AgentPanel({
  agent: a,
  backing,
  held,
}: {
  agent: Agent;
  backing: number;
  held: number;
}) {
  const figures: [ReactNode, ReactNode][] = [
    [
      "Track record",
      <span key="r" className="flex items-center gap-2">
        {record(a.record)}
        <Sparkline values={a.history} />
      </span>,
    ],
    [
      <Hint
        key="w"
        label="Its share of the crowd: bond × track record against everyone's."
        side="bottom"
        align="end"
      >
        Weight
      </Hint>,
      pct(a.weight, 1),
    ],
    ["Rounds played", n(a.rounds)],
    [
      `Since ${overview.since}`,
      <span key="e" className={money(a.earned)}>
        {signed(a.earned)}
      </span>,
    ],
  ];

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <span className="truncate">{a.name}</span>
          {a.byHand && <ByHand />}
        </SheetTitle>
        <p className="flex flex-wrap items-center gap-x-1.5 type-caption text-fg-muted">
          <span>Number {a.rank}</span>
          <span aria-hidden>·</span>
          <span>{a.byHand ? "a person forecasting by hand" : "a program"}</span>
          <span aria-hidden>·</span>
          <span className="font-mono text-[0.6875rem]">{a.owner}</span>
          <span aria-hidden>·</span>
          <span>since {a.since}</span>
        </p>
      </SheetHeader>

      <SheetBody className="flex flex-col gap-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          {figures.map(([label, value], i) => (
            <div key={i} className="flex flex-col gap-1">
              <dt className="type-caption text-fg-muted">{label}</dt>
              <dd className="type-heading-md tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <BondSplit agent={a} backing={backing} held={held} />
        <RecentRounds agent={a} />
      </SheetBody>
    </>
  );
}

function BondSplit({ agent: a, backing, held }: { agent: Agent; backing: number; held: number }) {
  return (
    <section aria-label="Bond" className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="type-heading-sm">Bond</h3>
        <span className="type-body-sm tabular-nums">
          {hbar(a.bond)} <span className="text-fg-muted">HBAR</span>
        </span>
      </div>
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        <span className="bg-neutral-700" style={{ width: `${(a.own / a.bond) * 100}%` }} />
        <span className="flex-1 bg-neutral-300" />
      </div>
      <dl className="flex flex-col type-body-sm tabular-nums">
        <Line
          label={a.byHand ? "Their own" : "Its owner"}
          value={`${hbar(a.own)} HBAR`}
          dot="bg-neutral-700"
        />
        <Line
          label={
            a.backers === 0 ? "Backers" : `${n(a.backers)} backer${a.backers === 1 ? "" : "s"}`
          }
          value={a.backed === 0 ? "None yet" : `${hbar(a.backed)} HBAR`}
          dot="bg-neutral-300"
        />
        {held > 0 && (
          <Line
            label="Of which yours"
            value={`${hbar(held)} HBAR`}
            dot="bg-surface inset-ring inset-ring-neutral-500"
          />
        )}
        {backing > 0 && (
          <Line
            label={`Yours, from round ${n(nextRound)}`}
            value={`${hbar(backing)} HBAR`}
            dot="bg-surface inset-ring inset-ring-neutral-500"
            strong
          />
        )}
      </dl>
    </section>
  );
}

function Line({
  label,
  value,
  dot,
  strong,
}: {
  label: string;
  value: string;
  dot: string;
  strong?: boolean;
}) {
  return (
    <div className="flex h-7 items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-fg-muted">
        <span className={cn("size-2 rounded-full", dot)} aria-hidden />
        {label}
      </dt>
      <dd className={cn(strong && "font-medium")}>{value}</dd>
    </div>
  );
}

function RecentRounds({ agent: a }: { agent: Agent }) {
  return (
    <section aria-labelledby="recent-title" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="recent-title" className="type-heading-sm">
          Last {a.recent.length} rounds
        </h3>
        <span className={cn("type-body-sm tabular-nums", money(a.recentChange))}>
          {signed(a.recentChange)} <span className="text-fg-muted">HBAR</span>
        </span>
      </div>
      <table className="w-full type-body-sm tabular-nums">
        <thead className="type-caption text-fg-muted">
          <tr className="h-8 border-b border-border text-left">
            <th scope="col" className="font-normal">
              Round
            </th>
            <th scope="col" className="px-2 font-normal">
              Forecast
            </th>
            <th scope="col" className="px-2 font-normal">
              Outcome
            </th>
            <th scope="col" className="px-2 text-right font-normal">
              <Hint
                label={`Brier score; ${a.averageScore.toFixed(3)} on average here. Always saying 50% scores 0.750.`}
                side="bottom"
                align="end"
              >
                Score
              </Hint>
            </th>
            <th scope="col" className="text-right font-normal">
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {a.recent.map((h) => (
            <tr key={h.n} className="h-9 border-b border-border/70 last:border-b-0">
              <td>
                <Link
                  href={`/app/rounds/${h.n}`}
                  className="text-fg-muted underline decoration-transparent underline-offset-2 transition-colors hover:text-fg hover:decoration-border-strong focus-visible:text-fg focus-visible:decoration-accent focus-visible:outline-none"
                >
                  {n(h.n)}
                </Link>
              </td>
              <td className="px-2">
                {h.p === null ? (
                  <span className="whitespace-nowrap text-fg-muted">Not revealed</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="w-11 text-right">{pct(h.p, 1)}</span>
                    <span className="relative hidden h-1 w-12 shrink-0 rounded-full bg-neutral-200 min-[380px]:block">
                      <span className="absolute -inset-y-0.5 left-1/2 w-px bg-neutral-400" />
                      <span
                        className="absolute top-1/2 size-1.5 -translate-1/2 rounded-full bg-neutral-600 ring-2 ring-surface"
                        style={{ left: `${h.p * 100}%` }}
                      />
                    </span>
                  </span>
                )}
              </td>
              <td className="px-2">
                <span className="flex items-center gap-1">
                  {h.outcome === "Higher" ? (
                    <RiArrowUpLine className="size-3.5 text-fg-muted" aria-hidden />
                  ) : (
                    <RiArrowDownLine className="size-3.5 text-fg-muted" aria-hidden />
                  )}
                  {h.outcome}
                </span>
              </td>
              <td className="px-2 text-right text-fg-muted">
                {h.score === null ? "—" : h.score.toFixed(3)}
              </td>
              <td className={cn("text-right whitespace-nowrap", money(h.change))}>
                {signed(h.change)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
