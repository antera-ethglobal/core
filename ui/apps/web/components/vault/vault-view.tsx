"use client";

import { cn } from "@repo/ui/cn";
import { useState } from "react";
import { encode, link, ROUNDS, type State } from "../../lib/live";
import { Action } from "../live/action";
import { useLive, Waiting } from "../live/data";
import { useWallet } from "../live/wallet";
import { amount, HcsLink, pct, SectionHead, signed, tone } from "../rounds/lib";

export function VaultView() {
  const { state, error } = useLive();
  if (!state) return <Waiting error={error} />;
  return (
    <div className="flex flex-col gap-10 px-6 pt-1 pb-28">
      <div className="grid items-start gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Balance s={state} />
        <Share s={state} />
      </div>
      <Rows s={state} />
    </div>
  );
}

function Balance({ s }: { s: State }) {
  const share = s.nav ? s.principal / s.nav : 0;
  const target = s.phase === 2 ? s.rounds[0]?.target : undefined;
  return (
    <section className="flex flex-col gap-4">
      <SectionHead title="What the vault holds">{target === undefined ? "No trade open" : `Round ${s.roundId} · target ${pct(target)} HBAR`}</SectionHead>
      <div className="flex justify-between tabular-nums">
        <div>
          <p className="type-heading-lg">
            {pct(share, 1)} <span className="type-body-sm text-fg-muted">HBAR</span>
          </p>
          <p className="type-caption text-fg-muted">{amount(s.principal)} HBAR</p>
        </div>
        <div className="text-right">
          <p className="type-heading-lg">
            {pct(1 - share, 1)} <span className="type-body-sm text-fg-muted">USDC</span>
          </p>
          <p className="type-caption text-fg-muted">{amount(s.usdc, 4)} USDC, worth {amount(Math.max(0, s.nav - s.principal))} HBAR</p>
        </div>
      </div>
      <div className="relative mt-6 h-9 overflow-visible rounded-full bg-neutral-100">
        <div className="h-full rounded-l-full bg-rose-300" style={{ width: `${share * 100}%` }} />
        <div className="absolute inset-y-0 left-0 w-1/4 rounded-l-full bg-[repeating-linear-gradient(135deg,transparent_0_5px,rgb(255_255_255/0.6)_5px_7px)]" />
        <div className="absolute inset-y-0 right-0 w-1/4 rounded-r-full bg-[repeating-linear-gradient(135deg,transparent_0_5px,rgb(255_255_255/0.6)_5px_7px)]" />
        {target !== undefined && (
          <div className="absolute -inset-y-1.5 w-0.5 bg-rose-800" style={{ left: `${target * 100}%` }}>
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 type-caption font-medium whitespace-nowrap">Target {pct(target)}</span>
          </div>
        )}
      </div>
      <div className="flex justify-around type-caption text-fg-muted">
        <span>25%</span>
        <span>50%</span>
        <span>75%</span>
      </div>
      <p className="type-caption text-fg-muted">The vault trades toward its target, which stays between 25% and 75% HBAR.</p>
    </section>
  );
}

function Share({ s }: { s: State }) {
  const { account, connect, send } = useWallet();
  const [value, setValue] = useState("5");
  const locked = s.phase === 2;
  const me = s.mine;
  return (
    <section className="flex flex-col gap-4 border-border lg:border-l lg:pl-8">
      <h2 className="type-heading-sm">Your share</h2>
      <p className="flex items-baseline gap-1.5 type-heading-lg leading-none tabular-nums">
        {me ? amount(me.worth) : "—"} <span className="type-body-sm text-fg-muted">HBAR</span>
      </p>
      {!account ? (
        <Action label="Connect wallet" run={connect} />
      ) : (
        <>
          <label className="flex items-center gap-2">
            <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className="h-9 w-28 rounded-full px-3.5 type-body-sm tabular-nums inset-ring inset-ring-border-strong" />
            <span className="type-body-sm text-fg-muted">HBAR</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Action label="Deposit" disabled={locked || !(Number(value) > 0)} run={() => send({ to: ROUNDS.address, data: encode("deposit"), value })} />
            {me && me.shares > 0n && (
              <Action variant="secondary" label="Withdraw all" disabled={locked} run={() => send({ to: ROUNDS.address, data: encode("withdraw", [me.shares]) })} />
            )}
          </div>
        </>
      )}
      <p className="type-caption text-fg-muted">{locked ? "Closed while a round is being held." : "Deposits and withdrawals close while a round is held."}</p>
    </section>
  );
}

function Rows({ s }: { s: State }) {
  const done = s.rounds.filter((r) => r.phase === 3).reverse();
  const pnl = done.reduce((sum, r) => sum + r.pnl, 0);
  const most = Math.max(...done.map((r) => Math.abs(r.pnl)), 1e-9);
  const row = "grid items-center gap-4 border-b border-border py-5 type-body-sm md:grid-cols-[9rem_minmax(0,1fr)_11rem]";
  return (
    <div className="border-t border-border">
      <div className={row}>
        <span>Value</span>
        <span className="text-fg-muted">Everything the vault owns, counted in HBAR</span>
        <span className="text-right tabular-nums">{amount(s.nav)} HBAR</span>
      </div>
      <div className={row}>
        <span>Per round</span>
        <div className="flex h-16 items-stretch gap-3">
          {done.map((r) => (
            <div key={r.id} className="relative flex-1" title={`Round ${r.id}: ${signed(r.pnl, 4)} HBAR against holding`}>
              <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
              <span
                className={cn("absolute inset-x-1/4 rounded-sm", r.pnl >= 0 ? "bottom-1/2 bg-success" : "top-1/2 bg-danger")}
                style={{ height: `${(Math.abs(r.pnl) / most) * 50}%` }}
              />
            </div>
          ))}
        </div>
        <span className="text-right tabular-nums">
          <span className={tone(pnl)}>{signed(pnl)} HBAR</span>
          <span className="block type-caption text-fg-muted">last {done.length} rounds, vs holding</span>
        </span>
      </div>
      <div className={row}>
        <span>Rules</span>
        <span className="text-fg-muted">
          Agents' bonds cover a loss first, up to {pct(s.rules.firstLoss)} of each. {pct(1 - s.rules.carry)} of a profit stays in the vault. One trade is capped at {s.rules.maxPosition} HBAR. Withdrawals pay out in HBAR.
        </span>
        <span className="text-right">
          <HcsLink href={link("contract", ROUNDS.contractId)}>Contract</HcsLink>
        </span>
      </div>
    </div>
  );
}
