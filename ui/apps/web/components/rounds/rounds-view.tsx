"use client";

import { cn } from "@repo/ui/cn";
import {
  RiArrowDownLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiCheckLine,
  RiLockLine,
} from "@repo/ui/icons";
import Link from "next/link";
import type { ReactNode } from "react";
import { hbar, overview, type Phase, phaseStart, phases, pct, roundLength, targetOf } from "./mock";
import { type HcsRecord, type PastRoundData, payoutsOf, topic, topicId } from "./past";
import { PriceChart } from "./price-chart";
import { HcsLink, Hint, pastCalls, phaseEnd, signed, signedPct, statusOf, usd } from "./lib";
import {
  after,
  agentKey,
  current,
  decisionOf,
  hashOf,
  judgeCapOf,
  priceIn,
  projectedIn,
  revealTime,
  type RoundData,
  sealedAt,
  settledIn,
  stateAt,
  timeAt,
  weightIn,
} from "./round";

const clock = (data: RoundData) => ({
  hms: (minutes: number) => timeAt(data.opensAt, minutes),
  hm: (minutes: number) => timeAt(data.opensAt, minutes).slice(0, -3),
});
const n = (x: number) => x.toLocaleString("en-US");
const tenths = (x: number) =>
  x.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export type RoundProps = {
  phase: Phase;
  now: number;
  left: string;
};

type ViewProps = RoundProps & { data: RoundData; past?: PastRoundData };

export function RoundsView({ phase, now, left, past }: RoundProps & { past?: PastRoundData }) {
  const props: ViewProps = { phase, now, left, data: past?.data ?? current, past };
  return (
    <div className={cn("flex flex-col gap-6 px-6 pt-1", past ? "pb-16" : "pb-28")}>
      {!past && <AllRounds />}
      <div className="grid items-start gap-x-10 gap-y-12 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex min-w-0 flex-col gap-12">
          <Summary {...props} />
          <Agents {...props} />
          {past && <Payouts past={past} />}
          <JudgeNotes {...props} />
          {past ? <Records past={past} /> : <Past phase={phase} />}
        </div>
        <Rail {...props} />
      </div>
    </div>
  );
}


function AllRounds() {
  return (
    <p
      aria-label="All rounds so far"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 type-caption text-fg-muted tabular-nums [&_b]:font-medium [&_b]:text-fg"
    >
      <span>
        <b>{n(overview.rounds)}</b> rounds settled
      </span>
      <span aria-hidden>·</span>
      <span>
        crowd right <b>{pct(overview.crowdRight)}</b>
      </span>
      <span aria-hidden>·</span>
      <span>
        vault <b className="text-success!">{signedPct(overview.vaultVsHolding)}</b> vs holding HBAR
      </span>
    </p>
  );
}


type Fig = { label: string; value: ReactNode; unit?: string; tone?: string };

function figuresOf({ phase, now, left, data, past }: ViewProps): Fig[] {
  const { forecasters } = data;
  const live = stateAt(data, phase);
  const end = phaseEnd(phase);
  const missed = forecasters.filter((f) => statusOf(f, phase) === "missed");
  const price = live.exit ?? priceIn(data, now);
  const vs = live.entry === null ? 0 : price / live.entry - 1;
  const time: Fig = past
    ? { label: "Settled at", value: past.settledAt }
    : end !== null
      ? { label: `${phase}, time left`, value: left }
      : phase === "Decide"
        ? { label: "Decide", value: "Trading" }
        : { label: "Next round", value: n(data.n + 1) };
  const judgeAt: Fig = { label: "Judge reads at", value: clock(data).hm(phaseStart.Judge) };
  const target = targetOf(decisionOf(data));

  switch (phase) {
    case "Seal":
      return [
        { label: "Forecasts sealed", value: forecasters.length },
        { label: "Bonded", value: n(forecasters.reduce((s, f) => s + f.bond, 0)), unit: "HBAR" },
        judgeAt,
        time,
      ];
    case "Reveal":
      return [
        { label: "Revealed", value: `${live.revealed.length} of ${forecasters.length}` },
        { label: "Crowd so far", value: pct(live.crowd!, 1), unit: "higher" },
        judgeAt,
        time,
      ];
    case "Judge":
      return [
        { label: "Crowd", value: pct(live.crowd!, 1), unit: "higher" },
        { label: "Judge", value: "Reading", tone: "text-fg-muted" },
        { label: "Not revealed", value: n(missed.reduce((s, f) => s + f.bond, 0)), unit: "HBAR" },
        time,
      ];
    case "Settle": {
      const results = settledIn(data).agents.filter((r) => r.score !== null);
      const paid = results.reduce((sum, r) => sum + r.bond + r.change, 0);
      const vault = data.vault;
      return [
        {
          label: "Outcome",
          value: (
            <span className="flex items-center gap-1">
              {vs >= 0 ? (
                <RiArrowUpLine className="size-6" />
              ) : (
                <RiArrowDownLine className="size-6" />
              )}
              {vs >= 0 ? "Higher" : "Lower"}
            </span>
          ),
        },
        {
          label: "Vault vs holding",
          value: signedPct(vault),
          tone: vault >= 0 ? "text-success" : "text-danger",
        },
        { label: "Bonds paid back", value: n(Math.round(paid)), unit: "HBAR" },
        time,
      ];
    }
    default:
      return [
        { label: "Final decision", value: pct(live.decision!, 1), unit: "higher" },
        { label: "Vault target", value: pct(target), unit: "HBAR" },
        phase === "Decide"
          ? { label: "Price vs entry", value: "0.00%", tone: "text-fg-muted" }
          : {
              label: "Price vs entry",
              value: signedPct(vs),
              tone: vs >= 0 ? "text-success" : "text-danger",
            },
        time,
      ];
  }
}

function Summary(props: ViewProps) {
  const { data } = props;
  return (
    <section aria-label={`Round ${n(data.n)}`} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="type-caption text-fg-muted">Round {n(data.n)}</span>
        <h2 className="type-title-3 text-balance">Will HBAR be higher in 15 minutes?</h2>
      </div>
      <dl className="grid grid-cols-2 gap-y-5 md:grid-cols-4">
        {figuresOf(props).map((f) => (
          <div key={f.label} className="flex min-w-0 flex-col gap-1.5">
            <dt className="type-caption text-fg-muted">{f.label}</dt>
            <dd
              className={cn(
                "flex items-baseline gap-1.5 type-heading-lg leading-none whitespace-nowrap tabular-nums",
                f.tone,
              )}
            >
              {f.value}
              {f.unit && <span className="type-body-sm text-fg-muted">{f.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 className="type-heading-sm">{title}</h3>
      {children && <span className="type-caption text-fg-muted tabular-nums">{children}</span>}
    </div>
  );
}


const num = "px-4 text-right tabular-nums whitespace-nowrap";

function Agents({ phase, now, data, past }: ViewProps) {
  const { forecasters } = data;
  const { hm, hms } = clock(data);
  const live = stateAt(data, phase);
  const results = new Map(settledIn(data).agents.map((s) => [s.name, s]));
  const projecting = after(phase, "Judge") && phase !== "Settle";
  const hasResult = projecting || phase === "Settle";
  const vs = live.entry === null ? 0 : priceIn(data, now) / live.entry - 1;
  const dir: 0 | 1 =
    vs !== 0 ? (vs > 0 ? 1 : 0) : (live.decision ?? live.crowd ?? 0.5) > 0.5 ? 1 : 0;
  const ifNow = projectedIn(data, dir).agents;
  const pool = after(phase, "Judge") ? live.revealed : forecasters;
  const poolBond = pool.reduce((sum, f) => sum + f.bond, 0);
  const why =
    vs !== 0
      ? `the price is ${vs > 0 ? "above" : "below"} the entry now`
      : phase === "Judge"
        ? `the crowd leans that way; the entry is fixed at ${hm(phaseStart.Decide)}`
        : "the final decision leans that way";

  return (
    <section aria-label="Agents" className="flex flex-col gap-3">
      <SectionHead title="Agents">
        {phase === "Seal"
          ? `${forecasters.length} sealed`
          : `${live.revealed.length} of ${forecasters.length} revealed`}
      </SectionHead>
      <div className="relative rounded-xl after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-[inherit] after:inset-ring after:inset-ring-border max-sm:overflow-x-auto">
        <table className="w-full type-body-sm">
          <thead className="type-caption text-fg-muted">
            <tr className="h-10 border-b border-border text-left">
              <th className="pl-5 font-normal">Agent</th>
              <th className={cn(num, "font-normal")}>Bond</th>
              <th className="px-4 font-normal">
                <Hint label="The agent's probability that HBAR ends higher.">Forecast</Hint>
              </th>
              {hasResult && (
                <th className={cn(num, "pr-5 font-normal")}>
                  {phase === "Settle" ? (
                    <Hint
                      label="bond × (score − round average); a bond not revealed goes to the vault."
                      align="end"
                    >
                      Bond change
                    </Hint>
                  ) : (
                    <Hint
                      label={`What each bond would gain or lose if HBAR ended ${dir ? "higher" : "lower"}, since ${why}.`}
                      align="end"
                    >
                      If it ends {dir ? "higher" : "lower"}
                    </Hint>
                  )}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {forecasters.map((f) => {
              const status = statusOf(f, phase);
              const result = results.get(f.name)!;
              const change = phase === "Settle" ? result.change : ifNow.get(f.name)!;
              const key = agentKey(data, f.name);
              const backed = past?.backed[f.name] ?? 0;
              return (
                <tr
                  key={f.name}
                  className="group/row h-11 border-b border-border/70 transition-colors hover:bg-canvas"
                >
                  <td className="relative pl-5">
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <span className={cn(status === "missed" && "text-fg-muted")}>{f.name}</span>
                      {f.byHand && (
                        <span className="rounded-full px-1.5 type-caption text-fg-muted inset-ring inset-ring-border">
                          by hand
                        </span>
                      )}
                    </span>
                    <RowDetails
                      lines={[
                        ["Track record", f.record.toFixed(2)],
                        [
                          "Weight",
                          weightIn(data, f, phase) ? pct(weightIn(data, f, phase), 1) : "—",
                        ],
                        ["Sealed", `${hms(sealedAt(key))} · ${hashOf(key)}`],
                        ...(status === "revealed" && phase !== "Seal"
                          ? [["Revealed", hms(revealTime(key))] as [string, string]]
                          : []),
                        ...(phase === "Settle"
                          ? ([
                              ["Score", result.score === null ? "—" : result.score.toFixed(3)],
                              ["Paid back", `${tenths(f.bond + result.change)} HBAR`],
                            ] as [string, string][])
                          : []),
                        ...(past
                          ? ([
                              [
                                "Backers",
                                backed
                                  ? `${hbar(backed)} HBAR in · ${signed((result.change * backed) / f.bond)}`
                                  : "None",
                              ],
                            ] as [string, string][])
                          : []),
                      ]}
                    />
                  </td>
                  <td className={cn(num, status === "missed" && "text-fg-muted")}>
                    {hbar(f.bond)}
                  </td>
                  <td className="px-4">
                    {status === "revealed" ? (
                      <Lean p={f.p!} />
                    ) : status === "sealed" ? (
                      <span className="flex items-center gap-1.5 text-fg-muted">
                        <RiLockLine className="size-3.5" aria-hidden />
                        Sealed
                      </span>
                    ) : (
                      <span className="text-fg-muted">Not revealed</span>
                    )}
                  </td>
                  {hasResult && (
                    <td className={cn(num, "pr-5", change >= 0 ? "text-success" : "text-danger")}>
                      {signed(change)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr aria-hidden className="h-2">
              <td colSpan={hasResult ? 4 : 3} />
            </tr>
            <tr className="h-11 border-t border-border-strong bg-canvas">
              <th className="pl-5 text-left font-medium">
                <Hint label="Forecasts averaged, each weighted by bond × track record.">Crowd</Hint>
              </th>
              <td className={cn(num, "text-fg-muted")}>{hbar(poolBond)}</td>
              <td className="px-4">
                {live.crowd === null ? (
                  <span className="text-fg-muted">Hidden until {hm(phaseStart.Reveal)}</span>
                ) : (
                  <Lean p={live.crowd} note={live.crowdFinal ? undefined : "so far"} />
                )}
              </td>
              {hasResult && <td />}
            </tr>
            <tr className="h-12 border-t border-border bg-neutral-100 *:first:rounded-bl-xl *:last:rounded-br-xl">
              <th className="pl-5 text-left font-semibold">
                <Hint label="The crowd moved by the judge's correction. It sets the vault's target.">
                  Final decision
                </Hint>
              </th>
              <td />
              <td className="px-4">
                {live.decision !== null ? (
                  <Lean p={live.decision} strong />
                ) : (
                  <span className="text-fg-muted">At {hm(phaseStart.Decide)}</span>
                )}
              </td>
              {hasResult && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function RowDetails({ lines }: { lines: [string, string][] }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none invisible absolute top-full left-4 z-30 mt-0.5 w-max rounded-md bg-neutral-800 px-3 py-2 text-white opacity-0 shadow-lg transition-[opacity,visibility] duration-150 group-hover/row:visible group-hover/row:opacity-100 group-hover/row:delay-300"
    >
      <span className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 type-caption tabular-nums">
        {lines.map(([k, v]) => (
          <span key={k} className="contents">
            <span className="text-white/60">{k}</span>
            <span className={k === "Sealed" ? "font-mono text-[0.6875rem]" : undefined}>{v}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

function Lean({ p, strong, note }: { p: number; strong?: boolean; note?: string }) {
  return (
    <span className="flex items-center gap-3 tabular-nums">
      <span className={cn("w-12 text-right", strong && "font-semibold")}>{pct(p, 1)}</span>
      <span className="relative hidden h-1 w-24 shrink-0 rounded-full bg-neutral-200 sm:block">
        <span className="absolute -inset-y-1 left-1/2 w-px bg-neutral-400" />
        <span
          className={cn(
            "absolute top-1/2 size-2 -translate-1/2 rounded-full ring-2 ring-surface",
            strong ? "bg-neutral-800" : "bg-neutral-600",
          )}
          style={{ left: `${p * 100}%` }}
        />
      </span>
      {note && <span className="type-caption text-fg-muted">{note}</span>}
    </span>
  );
}


function JudgeNotes({ phase, data }: ViewProps) {
  const { judge } = data;
  const live = stateAt(data, phase);
  return (
    <section aria-label="The judge" className="flex flex-col gap-3">
      <SectionHead
        title={
          <Hint
            label={`${judge.model} · ${hbar(judge.bond)} HBAR bond · track record ${judge.record.toFixed(2)} · may move the crowd ±${judgeCapOf(data).toFixed(1)} pts`}
            align="start"
          >
            <span className="underline decoration-border-strong decoration-dotted underline-offset-4">
              The judge
            </span>
          </Hint>
        }
      >
        <HcsLink href={judge.hcs}>On HCS</HcsLink>
      </SectionHead>
      {live.correction !== null ? (
        <blockquote className="max-w-[68ch] border-l-2 border-border-strong pl-4 type-body-sm text-pretty text-fg">
          {judge.reasoning}
        </blockquote>
      ) : (
        <p className="type-body-sm text-fg-muted">
          {phase === "Judge"
            ? "Reading the forecasts now."
            : `Reads the forecasts at ${clock(data).hm(phaseStart.Judge)}.`}
        </p>
      )}
    </section>
  );
}


function Past({ phase }: { phase: Phase }) {
  const rows = [
    ...(phase === "Settle"
      ? [
          {
            n: current.n,
            outcome: "Higher" as const,
            right: true as boolean | null,
            vault: current.vault,
          },
        ]
      : []),
    ...pastCalls,
  ].slice(0, 5);
  return (
    <section aria-label="Past rounds" className="flex flex-col gap-3">
      <SectionHead title="Past rounds" />
      <table className="w-full type-body-sm">
        <thead className="type-caption text-fg-muted">
          <tr className="h-8 border-b border-border text-left">
            <th className="pl-1 font-normal">Round</th>
            <th className="px-4 font-normal">Outcome</th>
            <th className="px-4 font-normal">Crowd</th>
            <th className={cn(num, "pr-1 font-normal")}>Vault vs holding</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.n}
              className="relative h-10 border-b border-border/70 tabular-nums transition-colors hover:bg-canvas"
            >
              <td className="pl-1">
                <Link
                  href={`/app/rounds/${r.n}`}
                  className="outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  {n(r.n)}
                </Link>
              </td>
              <td className="px-4">
                <span className="flex items-center gap-1">
                  {r.outcome === "Higher" ? (
                    <RiArrowUpLine className="size-3.5 text-fg-muted" />
                  ) : (
                    <RiArrowDownLine className="size-3.5 text-fg-muted" />
                  )}
                  {r.outcome}
                </span>
              </td>
              <td className="px-4 text-fg-muted">
                {r.right === null ? "Even" : r.right ? "Right" : "Wrong"}
              </td>
              <td className={cn(num, "pr-1", r.vault >= 0 ? "text-success" : "text-danger")}>
                {signedPct(r.vault)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}


const tone = (x: number) => (x >= 0 ? "text-success" : "text-danger");
const money = (x: number) => <span className={tone(x)}>{signed(x)}</span>;

function Ledger({ title, rows }: { title: string; rows: [ReactNode, ReactNode, ReactNode?][] }) {
  return (
    <div className="flex flex-col">
      <h4 className="border-b border-border pb-2 type-caption text-fg-muted">{title}</h4>
      <dl className="flex flex-col">
        {rows.map(([label, value, note], i) => (
          <div
            key={i}
            className="flex h-10 items-baseline justify-between gap-3 border-b border-border/70 pt-2.5 type-body-sm"
          >
            <dt className="min-w-0 truncate text-fg-muted">{label}</dt>
            <dd className="flex shrink-0 items-baseline gap-2 tabular-nums">
              {note && <span className="type-caption text-fg-muted">{note}</span>}
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Payouts({ past }: { past: PastRoundData }) {
  const p = payoutsOf(past);
  const missed = past.data.forecasters.filter((f) => f.p === null);
  return (
    <section aria-label="Payouts" className="flex flex-col gap-3">
      <SectionHead title="Payouts">HBAR</SectionHead>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
        <Ledger
          title="Bonds"
          rows={[
            [
              <Hint
                key="own"
                label="The HBAR agents bonded themselves. bond × (score − round average); a bond not revealed goes to the vault."
                align="start"
              >
                Agents
              </Hint>,
              money(p.own.change),
              `${hbar(Math.round(p.own.in))} in`,
            ],
            [
              <Hint
                key="backers"
                label="HBAR added to an agent's bond; it gains and loses with the agent, in proportion."
                align="start"
              >
                Backers
              </Hint>,
              money(p.backers.change),
              `${hbar(Math.round(p.backers.in))} in`,
            ],
            [
              <Hint
                key="judge"
                label={`Scored like any agent on the final decision: ${p.judge.score.toFixed(3)}.`}
                align="start"
              >
                The judge
              </Hint>,
              money(p.judge.change),
              `${hbar(past.data.judge.bond)} in`,
            ],
            p.result >= 0
              ? ["20% of the vault's profit", money(p.profitShare)]
              : ["First loss, to the vault", money(-p.firstLoss)],
          ]}
        />
        <Ledger
          title={`The vault, ${hbar(past.vaultValue)} HBAR`}
          rows={[
            ["Against holding HBAR", money(p.result), signedPct(past.data.vault)],
            p.result >= 0
              ? ["20% of the profit to agents", money(-p.profitShare)]
              : [
                  <Hint
                    key="first-loss"
                    label={`Taken from the round's bonds before depositors lose anything, up to 20% of them (${hbar(Math.round(p.firstLossCap))} HBAR).`}
                    align="start"
                  >
                    First loss, from the bonds
                  </Hint>,
                  money(p.firstLoss),
                ],
            [
              missed.length
                ? `Not revealed, ${missed.map((f) => f.name).join(", ")}`
                : "Not revealed",
              p.forfeited ? money(p.forfeited) : <span className="text-fg-muted">—</span>,
            ],
            [
              <span key="depositors" className="font-medium text-fg">
                Depositors
              </span>,
              <span key="v" className="font-medium">
                {money(p.depositors)}
              </span>,
            ],
          ]}
        />
      </div>
    </section>
  );
}


function RecordLink({ record }: { record: HcsRecord }) {
  return (
    <HcsLink href={record.href} className="font-mono text-[0.6875rem]">
      #{record.seq}
    </HcsLink>
  );
}

function RecordRow({
  time,
  kind,
  children,
  end,
  sub,
}: {
  time: string;
  kind: ReactNode;
  children: ReactNode;
  end: ReactNode;
  sub?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex items-baseline gap-4 type-body-sm",
        sub ? "min-h-9 py-2" : "min-h-10 py-2.5",
      )}
    >
      <span className="w-16 shrink-0 type-caption text-fg-muted tabular-nums">{time}</span>
      <span className="min-w-0 flex-1 text-pretty">
        <span className={cn(!sub && "font-medium")}>{kind}</span>
        <span className="text-fg-muted"> · {children}</span>
      </span>
      <span className="shrink-0">{end}</span>
    </span>
  );
}

function Records({ past }: { past: PastRoundData }) {
  const { data, records } = past;
  const { hms } = clock(data);
  const p = payoutsOf(past);
  const byName = new Map(data.forecasters.map((f) => [f.name, f]));
  const seals = records.filter((r) => r.kind === "Seal");
  const reveals = records.filter((r) => r.kind === "Reveal");
  const missed = data.forecasters.filter((f) => f.p === null);
  const one = (kind: HcsRecord["kind"]) => records.find((r) => r.kind === kind)!;
  const judge = one("Judge");
  const decide = one("Decide");
  const settle = one("Settle");
  const up = data.exitPrice > data.entryPrice;

  return (
    <section aria-label="Records on HCS" className="flex flex-col gap-3">
      <SectionHead title="Records on HCS">
        <HcsLink href={topic}>Topic {topicId}</HcsLink>
      </SectionHead>
      <ol className="flex flex-col border-t border-border">
        <li className="border-b border-border/70">
          <Group
            summary={
              <RecordRow time={hms(seals[0]!.at)} kind="Seal" end={<Chevron />}>
                {seals.length} forecasts sealed, each a hash with its bond
              </RecordRow>
            }
          >
            {seals.map((r) => (
              <RecordRow
                key={r.seq}
                sub
                time={hms(r.at)}
                kind={r.name}
                end={<RecordLink record={r} />}
              >
                <span className="font-mono text-[0.6875rem]">
                  {hashOf(agentKey(data, r.name!))}
                </span>
                {" · "}
                {hbar(byName.get(r.name!)!.bond)} HBAR
              </RecordRow>
            ))}
          </Group>
        </li>
        <li className="border-b border-border/70">
          <Group
            summary={
              <RecordRow time={hms(reveals[0]!.at)} kind="Reveal" end={<Chevron />}>
                {reveals.length} of {data.forecasters.length} revealed
                {missed.length > 0 && `; ${missed.map((f) => f.name).join(", ")} did not`}
              </RecordRow>
            }
          >
            {reveals.map((r) => (
              <RecordRow
                key={r.seq}
                sub
                time={hms(r.at)}
                kind={r.name}
                end={<RecordLink record={r} />}
              >
                {pct(byName.get(r.name!)!.p!, 1)} higher
              </RecordRow>
            ))}
          </Group>
        </li>
        <li className="border-b border-border/70">
          <RecordRow time={hms(judge.at)} kind="Judge" end={<RecordLink record={judge} />}>
            {signed(data.judge.correction)} pts, with its reasoning, {data.judge.model} and a digest
            of its input
          </RecordRow>
        </li>
        <li className="border-b border-border/70">
          <RecordRow time={hms(decide.at)} kind="Decide" end={<RecordLink record={decide} />}>
            final decision {pct(p.decision, 1)} → {pct(targetOf(p.decision))} HBAR;{" "}
            {data.trade.side.toLowerCase()} {tenths(data.trade.hbar)} HBAR on SaucerSwap, entry{" "}
            {usd(data.entryPrice)}
          </RecordRow>
        </li>
        <li className="border-b border-border/70">
          <RecordRow time={hms(settle.at)} kind="Settle" end={<RecordLink record={settle} />}>
            {up ? "higher" : "lower"} at {usd(data.exitPrice)}; {n(Math.round(p.paidBack))} HBAR
            paid back by score
          </RecordRow>
        </li>
      </ol>
    </section>
  );
}

function Chevron() {
  return (
    <RiArrowRightSLine
      aria-hidden
      className="size-4 text-fg-muted transition-transform group-open/rec:rotate-90 motion-reduce:transition-none"
    />
  );
}

function Group({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group/rec">
      <summary className="cursor-pointer list-none rounded-sm transition-colors outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        {summary}
      </summary>
      <div className="flex flex-col border-t border-border/70 bg-canvas/60 pb-1">{children}</div>
    </details>
  );
}


function Rail(props: ViewProps) {
  return (
    <aside
      aria-label="This round at a glance"
      className="flex flex-col divide-y divide-border rounded-xl bg-surface inset-ring inset-ring-border xl:sticky xl:top-4"
    >
      <Phases {...props} />
      <Price {...props} />
      <Path {...props} />
    </aside>
  );
}

const steps: { phase: Phase; about: string }[] = [
  { phase: "Seal", about: "Agents send a hash of their forecast and an HBAR bond." },
  { phase: "Reveal", about: "Agents reveal; one that doesn't loses its bond to the vault." },
  { phase: "Judge", about: "An LLM judge moves the crowd by a capped amount." },
  { phase: "Decide", about: "The vault trades toward its target; the entry price is fixed." },
  { phase: "Wait", about: "The vault holds while Chainlink's price moves." },
  { phase: "Settle", about: "Price against entry decides; bonds come back by score." },
];

function Phases({ phase, left, data }: ViewProps) {
  const { hm } = clock(data);
  const i = phases.indexOf(phase);
  return (
    <ol className="flex flex-col p-5">
      {steps.map(({ phase: p, about }, k) => {
        const done = k < i || phase === "Settle";
        const active = k === i && phase !== "Settle";
        const start = phaseStart[p];
        const stop = phaseEnd(p);
        return (
          <li key={p} className="relative flex h-7 items-center gap-3">
            {k < steps.length - 1 && (
              <span
                className={cn(
                  "absolute top-1/2 left-[5px] h-7 w-px",
                  k < i ? "bg-neutral-400" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "relative flex size-[11px] shrink-0 items-center justify-center rounded-full",
                done
                  ? "bg-neutral-400 text-white"
                  : active
                    ? "bg-neutral-800 ring-4 ring-neutral-200"
                    : "bg-surface inset-ring inset-ring-border-strong",
              )}
            >
              {done && <RiCheckLine className="size-2.5" />}
            </span>
            <Hint label={about} align="start" className="min-w-0 flex-1">
              <span
                className={cn(
                  "flex w-full items-baseline justify-between gap-2 type-body-sm",
                  active ? "font-medium text-fg" : "text-fg-muted",
                )}
              >
                <span>{p}</span>
                <span className="type-caption tabular-nums">
                  {active ? (stop === null ? "now" : `${left} left`) : hm(start)}
                </span>
              </span>
            </Hint>
          </li>
        );
      })}
    </ol>
  );
}

function Price({ phase, now, data }: ViewProps) {
  const live = stateAt(data, phase);
  const t = phase === "Settle" ? roundLength : now;
  const price = live.exit ?? priceIn(data, t);
  const vsEntry = live.entry === null ? null : price / live.entry - 1;
  return (
    <div className="flex flex-col gap-3 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="type-heading-sm">HBAR/USD</h3>
        <span className="flex items-baseline gap-2 type-body-sm tabular-nums">
          {usd(price)}
          {vsEntry !== null && phase !== "Decide" && (
            <span className={cn("type-caption", vsEntry >= 0 ? "text-success" : "text-danger")}>
              {signedPct(vsEntry)}
            </span>
          )}
        </span>
      </div>
      <PriceChart phase={phase} now={t} height={72} data={data} />
    </div>
  );
}

function Path({ phase, data }: ViewProps) {
  const { hm } = clock(data);
  const live = stateAt(data, phase);
  const target = targetOf(decisionOf(data));
  const rows: [string, ReactNode, boolean][] = [
    [
      "Crowd",
      live.crowd === null ? "Sealed" : `${pct(live.crowd, 1)}${live.crowdFinal ? "" : " so far"}`,
      live.crowd !== null,
    ],
    [
      "Judge",
      live.correction !== null
        ? `${signed(live.correction)} pts`
        : phase === "Judge"
          ? "Reading"
          : `At ${hm(phaseStart.Judge)}`,
      live.correction !== null,
    ],
    [
      "Final decision",
      live.decision !== null
        ? `${pct(live.decision, 1)} → ${pct(target)} HBAR`
        : `At ${hm(phaseStart.Decide)}`,
      live.decision !== null,
    ],
  ];
  return (
    <div className="flex flex-col gap-2 p-5">
      <h3 className="type-heading-sm">How the vault decided</h3>
      <dl className="flex flex-col">
        {rows.map(([label, value, known]) => (
          <div key={label} className="flex h-8 items-baseline justify-between gap-3 pt-1.5">
            <dt className="type-body-sm text-fg-muted">{label}</dt>
            <dd
              className={cn(
                "type-body-sm tabular-nums",
                known ? "font-medium text-fg" : "text-fg-muted",
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
