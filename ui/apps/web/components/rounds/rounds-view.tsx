"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { RiArrowDownLine, RiArrowUpLine, RiCheckLine, RiLockLine } from "@repo/ui/icons";
import { Sheet, SheetContent } from "@repo/ui/sheet";
import { useState } from "react";
import { type Agent, hcsRecord, link, payouts, ROUNDS, type State } from "../../lib/live";
import { useLive, Waiting } from "../live/data";
import { Forecast, useReveal } from "./forecast";
import { amount, countdown, Figure, HcsLink, hm, pct, SectionHead, signed, tone } from "./lib";
import { PriceChart } from "./price-chart";
import { phases, type Stage, stageOf } from "./stage";

const num = "px-4 text-right tabular-nums whitespace-nowrap";

const forecastersOf = (agents: Agent[]) => agents.filter((a) => a.sealed && a.name !== "judge");

function crowdOf(agents: Agent[]) {
  const shown = agents.filter((a) => a.revealed);
  const weight = shown.reduce((sum, a) => sum + a.bond * a.reputation, 0);
  return weight ? shown.reduce((sum, a) => sum + a.bond * a.reputation * a.prob!, 0) / weight : null;
}

export function RoundsView() {
  const { state, error, now } = useLive();
  const stage = state ? stageOf(state, now) : { key: "Asleep" as const, until: 0 };
  const reveal = useReveal(state, stage);
  const [open, setOpen] = useState(false);
  if (!state) return <Waiting error={error} />;

  return (
    <div className="flex flex-col gap-6 px-6 pt-1 pb-28">
      <AllRounds s={state} />
      <div className="grid items-start gap-x-10 gap-y-12 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex min-w-0 flex-col gap-12">
          <Summary s={state} stage={stage} now={now} onForecast={() => setOpen(true)} />
          <Agents s={state} />
          <Judge s={state} />
          <Past s={state} />
        </div>
        <Rail s={state} stage={stage} />
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <div className="flex flex-col gap-5 overflow-y-auto p-6">
            <h2 className="type-title-3">Forecast round {state.roundId}</h2>
            <Forecast s={state} stage={stage} now={now} reveal={reveal} />
            <Button size="sm" variant="ghost" className="self-start" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function AllRounds({ s }: { s: State }) {
  const done = s.rounds.filter((r) => r.phase === 3 && r.blend);
  const right = done.filter((r) => r.blend!.crowd > 0.5 === r.up).length;
  const pnl = done.reduce((sum, r) => sum + r.pnl, 0);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 type-caption text-fg-muted tabular-nums [&_b]:font-medium [&_b]:text-fg">
      <span>
        <b>{done.length}</b> recent rounds settled
      </span>
      <span aria-hidden>·</span>
      <span>
        crowd right <b>{done.length ? pct(right / done.length) : "—"}</b>
      </span>
      <span aria-hidden>·</span>
      <span>
        vault <span className={tone(pnl)}>{signed(pnl)} HBAR</span> vs holding
      </span>
      <span aria-hidden>·</span>
      <HcsLink href={link("topic", ROUNDS.topicId)}>{s.hcsCount} records on HCS</HcsLink>
    </p>
  );
}

function Summary({ s, stage, now, onForecast }: { s: State; stage: Stage; now: number; onForecast: () => void }) {
  const r = s.rounds[0];
  const decided = r && s.phase >= 2;
  const sealed = forecastersOf(s.agents);
  const revealed = sealed.filter((a) => a.revealed);
  const crowd = crowdOf(sealed);
  const vs = decided && r.entryPrice ? s.price / r.entryPrice - 1 : 0;
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="type-caption text-fg-muted">Round {s.roundId}</span>
          <h2 className="type-title-3 text-balance">Will HBAR be higher in {Math.round(s.rules.horizonSec / 60)} minutes?</h2>
        </div>
        <Button size="sm" fill="var(--color-rose-800)" onClick={onForecast}>
          Forecast this round
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-y-5 md:grid-cols-4">
        {decided ? (
          <>
            <Figure label="Final decision" value={pct(r.consensus, 1)} unit="higher" />
            <Figure label="Vault target" value={pct(r.target)} unit="HBAR" />
            <Figure label="Price vs entry" value={`${signed(vs * 100, 2)}%`} className={tone(vs)} />
          </>
        ) : (
          <>
            <Figure label={stage.key === "Seal" ? "Forecasts sealed" : "Revealed"} value={stage.key === "Seal" ? sealed.length : `${revealed.length} of ${sealed.length}`} />
            <Figure label="Crowd so far" value={crowd === null ? "Hidden" : pct(crowd, 1)} unit={crowd === null ? undefined : "higher"} />
            <Figure label="HBAR/USD" value={`$${s.price.toFixed(5)}`} />
          </>
        )}
        {stage.until ? (
          <Figure label={`${stage.key}, time left`} value={countdown(stage.until - now)} />
        ) : (
          <Figure label="Status" value={stage.key === "Asleep" ? "Asleep" : "Hedera calling"} />
        )}
      </dl>
    </section>
  );
}

function Lean({ p, strong }: { p: number; strong?: boolean }) {
  return (
    <span className="flex items-center gap-3 tabular-nums">
      <span className={cn("w-12 text-right", strong && "font-semibold")}>{pct(p, 1)}</span>
      <span className="relative hidden h-1 w-24 shrink-0 rounded-full bg-neutral-200 sm:block">
        <span className="absolute -inset-y-1 left-1/2 w-px bg-neutral-400" />
        <span className={cn("absolute top-1/2 size-2 -translate-1/2 rounded-full ring-2 ring-surface", strong ? "bg-neutral-800" : "bg-neutral-600")} style={{ left: `${p * 100}%` }} />
      </span>
    </span>
  );
}

function Agents({ s }: { s: State }) {
  const r = s.rounds[0];
  const decided = r && s.phase >= 2;
  const entrants = forecastersOf(s.agents);
  const revealed = entrants.filter((a) => a.revealed);
  const crowd = decided && r.blend ? r.blend.crowd : crowdOf(entrants);
  const up = decided && r.entryPrice && s.price !== r.entryPrice ? s.price > r.entryPrice : ((decided ? r.consensus : crowd) ?? 0.5) > 0.5;
  const change = new Map(
    revealed.length
      ? payouts(revealed.map((a) => ({ address: a.address, bond: a.bond, prob: a.prob!, rep: a.reputation })), up, 0).map((e) => [e.address, e.paid - e.bond] as const)
      : [],
  );
  return (
    <section className="flex flex-col gap-3">
      <SectionHead title="Agents">
        {revealed.length} of {entrants.length} revealed
      </SectionHead>
      <div className="overflow-x-auto rounded-xl inset-ring inset-ring-border">
        <table className="w-full type-body-sm">
          <thead className="type-caption text-fg-muted">
            <tr className="h-10 border-b border-border text-left">
              <th className="pl-5 font-normal">Agent</th>
              <th className={cn(num, "font-normal")}>Bond</th>
              <th className="px-4 font-normal">Forecast</th>
              <th className={cn(num, "pr-5 font-normal")}>If it ends {up ? "higher" : "lower"}</th>
            </tr>
          </thead>
          <tbody>
            {entrants.length === 0 && (
              <tr className="h-11 border-b border-border/70">
                <td colSpan={4} className="pl-5 text-fg-muted">No forecast sealed in this round yet.</td>
              </tr>
            )}
            {entrants.map((a) => (
              <tr key={a.address} className="h-11 border-b border-border/70 transition-colors hover:bg-canvas">
                <td className="py-1.5 pl-5">
                  <a href={a.ens ? `/app/agents?name=${a.ens.label}` : link("account", a.address)} title={a.reason?.text}>
                    {a.name}
                  </a>
                  {a.reason?.paid && (
                    <a href={a.reason.paid.href} target="_blank" rel="noreferrer" className="block type-caption text-fg-muted">
                      paid {a.reason.paid.amountHbar} HBAR for data ↗
                    </a>
                  )}
                </td>
                <td className={num}>{amount(a.bond, 1)}</td>
                <td className="px-4">
                  {a.revealed ? (
                    <Lean p={a.prob!} />
                  ) : (
                    <span className="flex items-center gap-1.5 text-fg-muted">
                      <RiLockLine className="size-3.5" aria-hidden />
                      Sealed
                    </span>
                  )}
                </td>
                <td className={cn(num, "pr-5", tone(change.get(a.address) ?? 0))}>{change.has(a.address) ? signed(change.get(a.address)!) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="h-11 border-t border-border-strong bg-canvas">
              <th className="pl-5 text-left font-medium">Crowd</th>
              <td className={cn(num, "text-fg-muted")}>{amount(revealed.reduce((sum, a) => sum + a.bond, 0), 1)}</td>
              <td className="px-4">{crowd === null ? <span className="text-fg-muted">Hidden until reveal</span> : <Lean p={crowd} />}</td>
              <td />
            </tr>
            <tr className="h-12 border-t border-border bg-neutral-100">
              <th className="pl-5 text-left font-semibold">Final decision</th>
              <td />
              <td className="px-4">{decided ? <Lean p={r.consensus} strong /> : <span className="text-fg-muted">At {hm(s.decideAt)}</span>}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function Judge({ s }: { s: State }) {
  const r = s.rounds.find((x) => x.note?.text);
  return (
    <section className="flex flex-col gap-3">
      <SectionHead title={r ? `The judge, round ${r.id}` : "The judge"}>
        {r?.hcs.decision ? <HcsLink href={hcsRecord(r.hcs.decision)}>On HCS</HcsLink> : null}
      </SectionHead>
      {r ? (
        <blockquote className="max-w-[68ch] border-l-2 border-border-strong pl-4 type-body-sm text-pretty text-fg">{r.note!.text}</blockquote>
      ) : (
        <p className="type-body-sm text-fg-muted">Reads the forecasts after the reveal window.</p>
      )}
    </section>
  );
}

function Past({ s }: { s: State }) {
  return (
    <section className="flex flex-col gap-3">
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
          {s.rounds.filter((r) => r.phase >= 3).map((r) => (
            <tr key={r.id} className="h-10 border-b border-border/70 tabular-nums">
              <td className="pl-1">{r.hcs.outcome ? <HcsLink href={hcsRecord(r.hcs.outcome)}>{r.id}</HcsLink> : r.id}</td>
              <td className="px-4">
                {r.phase === 4 ? (
                  "Voided"
                ) : (
                  <span className="flex items-center gap-1">
                    {r.up ? <RiArrowUpLine className="size-3.5 text-fg-muted" /> : <RiArrowDownLine className="size-3.5 text-fg-muted" />}
                    {r.up ? "Higher" : "Lower"}
                  </span>
                )}
              </td>
              <td className="px-4 text-fg-muted">{r.phase === 4 || !r.blend ? "—" : r.blend.crowd > 0.5 === r.up ? "Right" : "Wrong"}</td>
              <td className={cn(num, "pr-1", tone(r.pnl))}>{r.phase === 4 ? "—" : `${signed(r.pnl, 4)} HBAR`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Rail({ s, stage }: { s: State; stage: Stage }) {
  const index = phases.indexOf(stage.key as (typeof phases)[number]);
  const r = s.rounds[0];
  const result = s.phase === 2 ? s.settleAfter : s.decideAt + s.rules.horizonSec;
  const times = [s.commitEnd, s.revealEnd, s.decideAt, s.decideAt, result, result];
  const decided = s.rounds.find((x) => x.blend && (x.phase === 2 || x.phase === 3));
  return (
    <aside className="flex flex-col divide-y divide-border rounded-xl inset-ring inset-ring-border">
      <ol className="flex flex-col p-5">
        {phases.map((phase, k) => (
          <li key={phase} className="flex h-7 items-center gap-3 type-body-sm">
            <span className={cn("grid size-3 place-items-center rounded-full", k < index ? "bg-neutral-400 text-white" : k === index ? "bg-neutral-800" : "inset-ring inset-ring-border-strong")}>
              {k < index && <RiCheckLine className="size-2.5" />}
            </span>
            <span className={cn("flex-1", k === index ? "font-medium text-fg" : "text-fg-muted")}>{phase}</span>
            <span className="type-caption text-fg-muted tabular-nums">{times[k] ? hm(times[k]!) : ""}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-baseline justify-between">
          <h3 className="type-heading-sm">HBAR/USD</h3>
          <span className="type-caption tabular-nums">${s.price.toFixed(5)}</span>
        </div>
        <PriceChart entry={s.phase === 2 && r ? r.entryPrice : null} />
      </div>
      {decided?.blend && (
        <div className="flex flex-col gap-3 p-5 type-body-sm">
          <h3 className="type-heading-sm">How the vault decided</h3>
          <dl className="flex flex-col gap-2 tabular-nums">
            {[
              ["Crowd", pct(decided.blend.crowd, 1)],
              ["Judge", decided.blend.judge === null ? "Silent" : `${signed((decided.consensus - decided.blend.crowd) * 100, 1)} pts`],
              ["Final decision", `${pct(decided.consensus, 1)} → ${pct(decided.target)} HBAR`],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-fg-muted">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="type-caption text-fg-muted">Round {decided.id}</p>
        </div>
      )}
    </aside>
  );
}
