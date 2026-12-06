"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowRightSLine } from "@repo/ui/icons";
import { Sheet, SheetContent } from "@repo/ui/sheet";
import { type MouseEvent, type ReactNode, useState } from "react";
import { HcsLink, Hint, signed } from "@/components/rounds/lib";
import { overview } from "@/components/rounds/mock";
import { AgentPanel } from "./agent-panel";
import { BackForm } from "./back-form";
import { type Agent, agents, referee, walletBalance } from "./mock";
import { ByHand, money, n, record, Sparkline } from "./parts";
import { backings as visitorBackings } from "@/components/portfolio/mock";

const settledSince = overview.since;

const held = Object.fromEntries(visitorBackings.map((b) => [b.name, b.hbar]));

export function AgentsView({ initialAgent }: { initialAgent?: string }) {
  const [selected, setSelected] = useState<Agent | null>(
    () => agents.find((a) => a.name === initialAgent) ?? null,
  );
  const [open, setOpen] = useState(selected !== null);
  const [balance, setBalance] = useState(walletBalance);
  const [backings, setBackings] = useState<Record<string, number>>({});

  const openAgent = (agent: Agent, opener: HTMLElement) => {
    opener.focus({ preventScroll: true });
    setSelected(agent);
    setOpen(true);
  };

  const [first, second, third, ...rest] = agents;
  const podium = [first!, second!, third!];
  const current = open ? selected?.name : undefined;

  return (
    <div className="flex flex-col gap-12 px-6 pt-1 pb-28">
      <Judge />

      <section aria-labelledby="standings" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="standings" className="type-heading-sm">
            Standings
          </h2>
          <span className="type-caption text-fg-muted tabular-nums">
            {agents.length} agents by track record · {n(overview.rounds)} rounds since{" "}
            {settledSince}
          </span>
        </div>

        <ol className="grid border-y border-border max-md:divide-y max-md:divide-border md:grid-cols-3 md:divide-x md:divide-border">
          {podium.map((a) => (
            <li key={a.name} className="min-w-0">
              <Podium
                agent={a}
                selected={current === a.name}
                onOpen={(e) => openAgent(a, e.currentTarget)}
              />
            </li>
          ))}
        </ol>

        <Ledger rows={rest} selected={current} onOpen={openAgent} />
      </section>

      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) return;
          const url = new URL(window.location.href);
          if (!url.searchParams.has("agent")) return;
          url.searchParams.delete("agent");
          window.history.replaceState(null, "", url);
        }}
      >
        <SheetContent
          footer={
            selected && (
              <BackForm
                key={selected.name}
                agent={selected}
                balance={balance}
                onBack={(amount) => {
                  setBalance((b) => Math.round((b - amount) * 1e8) / 1e8);
                  setBackings((all) => ({
                    ...all,
                    [selected.name]: (all[selected.name] ?? 0) + amount,
                  }));
                }}
              />
            )
          }
        >
          {selected && (
            <AgentPanel
              agent={selected}
              backing={backings[selected.name] ?? 0}
              held={held[selected.name] ?? 0}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}


function Judge() {
  return (
    <section
      aria-labelledby="judge"
      className="grid gap-x-10 gap-y-5 rounded-xl px-5 py-5 inset-ring inset-ring-border sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center forced-colors:border"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id="judge" className="type-title-3">
          The judge
        </h2>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 type-caption text-fg-muted">
          <span className="font-mono">{referee.model}</span>
          <span aria-hidden>·</span>
          <HcsLink>Reasoning on HCS</HcsLink>
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
        <JudgeFigure label="Track record">
          <span className="flex items-center gap-2">
            {record(referee.record)}
            <Hint label={`${signed(referee.trend, 2)} over the last 100 rounds`}>
              <Sparkline values={referee.history} />
            </Hint>
          </span>
        </JudgeFigure>
        <JudgeFigure label="Bond" unit="HBAR">
          {n(referee.bond)}
        </JudgeFigure>
        <JudgeFigure
          label={
            <Hint label="Its correction is capped at 15 points and shrinks with its track record.">
              <span className="underline decoration-border-strong decoration-dotted underline-offset-4">
                May move the crowd
              </span>
            </Hint>
          }
          unit="pts"
        >
          ±{referee.cap.toFixed(1)}
        </JudgeFigure>
        <JudgeFigure label={`Since ${settledSince}`} unit="HBAR" tone={money(referee.earned)}>
          {signed(referee.earned)}
        </JudgeFigure>
      </dl>
    </section>
  );
}

function JudgeFigure({
  label,
  unit,
  tone,
  children,
}: {
  label: ReactNode;
  unit?: string;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="type-caption whitespace-nowrap text-fg-muted">{label}</dt>
      <dd
        className={cn(
          "flex items-baseline gap-1 type-heading-sm whitespace-nowrap tabular-nums",
          tone,
        )}
      >
        {children}
        {unit && <span className="type-caption font-normal text-fg-muted">{unit}</span>}
      </dd>
    </div>
  );
}


function Podium({
  agent,
  selected,
  onOpen,
}: {
  agent: Agent;
  selected: boolean;
  onOpen: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${agent.name}, number ${agent.rank}. Open record and back`}
      className={cn(
        "group flex h-full w-full items-center gap-4 px-1 py-5 text-left transition-colors outline-none hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent md:flex-col md:items-stretch md:gap-5 md:px-6 md:py-6 md:in-[li:first-child]:pl-1 md:in-[li:last-child]:pr-1",
        selected && "bg-neutral-100 hover:bg-neutral-100",
      )}
    >
      <span className="flex shrink-0 items-start justify-between gap-3 max-md:w-8">
        <span
          aria-hidden
          className="font-serif text-[2.25rem] leading-none tracking-[-0.03em] text-neutral-400 tabular-nums md:text-[2.75rem]"
        >
          {agent.rank}
        </span>
        <RiArrowRightSLine
          aria-hidden
          className="size-4 text-fg-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-md:hidden"
        />
      </span>
      <span className="flex min-w-0 flex-col gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate type-title-3 md:type-title-2">{agent.name}</span>
          {agent.byHand && <ByHand />}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 type-caption text-fg-muted tabular-nums">
          <span className="flex items-center gap-1.5">
            <Sparkline values={agent.history} width={40} height={14} />
            <b className="font-medium text-fg">{record(agent.record)}</b>
          </span>
          <span aria-hidden>·</span>
          <span>{n(agent.bond)} HBAR bond</span>
          <span aria-hidden>·</span>
          <span>
            <span className={money(agent.earned)}>{signed(agent.earned)}</span> since {settledSince}
          </span>
        </span>
      </span>
    </button>
  );
}


const num = "px-2 text-right tabular-nums whitespace-nowrap sm:px-4";

function Ledger({
  rows,
  selected,
  onOpen,
}: {
  rows: Agent[];
  selected?: string;
  onOpen: (agent: Agent, opener: HTMLElement) => void;
}) {
  return (
    <div className="relative rounded-xl after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-[inherit] after:inset-ring after:inset-ring-border max-sm:overflow-x-auto">
      <table className="w-full type-body-sm">
        <caption className="sr-only">Agents ranked 4 to {rows.at(-1)?.rank}</caption>
        <thead className="type-caption text-fg-muted">
          <tr className="h-10 border-b border-border text-left">
            <th scope="col" className="pr-2 pl-3 font-normal sm:pr-3 sm:pl-5">
              <span className="sr-only">Rank</span>
            </th>
            <th scope="col" className="w-full pr-2 font-normal">
              Agent
            </th>
            <th scope="col" className={cn(num, "font-normal")}>
              Track record
            </th>
            <th scope="col" className={cn(num, "font-normal max-sm:hidden")}>
              Bond
            </th>
            <th scope="col" className={cn(num, "font-normal max-lg:hidden")}>
              Backers
            </th>
            <th scope="col" className={cn(num, "pr-3 font-normal sm:pr-2")}>
              <Hint
                label={`What its bonds gained or lost, all rounds since ${settledSince}, in HBAR.`}
                align="end"
              >
                Since {settledSince}
              </Hint>
            </th>
            <th aria-hidden className="w-9 pr-2 max-sm:hidden" />
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr
              key={a.name}
              onClick={(e) =>
                onOpen(
                  a,
                  e.currentTarget.querySelector<HTMLElement>("th button") ?? e.currentTarget,
                )
              }
              className={cn(
                "group/row relative h-11 cursor-pointer border-b border-border/70 transition-colors last:border-b-0 hover:bg-canvas",
                selected === a.name && "bg-neutral-100 hover:bg-neutral-100",
              )}
            >
              <td className="pr-2 pl-3 text-right text-fg-muted tabular-nums sm:pr-3 sm:pl-5">
                {a.rank}
              </td>
              <th scope="row" className="pr-2 text-left font-normal">
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(a, e.currentTarget);
                    }}
                    aria-haspopup="dialog"
                    className="rounded-sm text-fg outline-none after:absolute after:inset-0 focus-visible:underline focus-visible:decoration-accent focus-visible:underline-offset-4"
                  >
                    {a.name}
                  </button>
                  {a.byHand && <ByHand />}
                </span>
              </th>
              <td className={num}>
                <span className="inline-flex items-center gap-2">
                  <Sparkline values={a.history} width={40} height={14} className="max-sm:hidden" />
                  {record(a.record)}
                </span>
              </td>
              <td className={cn(num, "max-sm:hidden")}>{n(a.bond)}</td>
              <td className={cn(num, "text-fg-muted max-lg:hidden")}>
                {a.backers === 0 ? "—" : a.backers}
              </td>
              <td className={cn(num, "pr-3 sm:pr-2", money(a.earned))}>{signed(a.earned)}</td>
              <td className="pr-3 text-fg-muted max-sm:hidden">
                <RiArrowRightSLine
                  aria-hidden
                  className="size-4 opacity-0 transition-opacity group-hover/row:opacity-100"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
