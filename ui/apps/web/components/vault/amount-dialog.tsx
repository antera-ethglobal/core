"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { DialogBody, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@repo/ui/dialog";
import { RiCheckLine, RiLockLine } from "@repo/ui/icons";
import Link from "next/link";
import { type FormEvent, type ReactNode, useId, useRef, useState } from "react";
import { dollars, fmt, pct } from "./format";
import { minAmount, opensAgainAt, type Vault, type Visitor } from "./mock";

export type Kind = "deposit" | "withdraw";
export type Confirmed =
  | { kind: "deposit"; hbar: number; shares: number }
  | { kind: "withdraw"; hbar: number; usdc: number; shares: number };

type Check = { value: number; error: null } | { value: null; error: string };

function check(raw: string, max: number, kind: Kind): Check {
  const text = raw.trim().replace(/,/g, "");
  if (text === "") return { value: null, error: "Enter an amount." };
  const value = Number(text);
  if (!/^\d*\.?\d*$/.test(text) || !Number.isFinite(value))
    return { value: null, error: "Enter a number, like 100 or 12.5." };
  if (value < minAmount) return { value: null, error: `The minimum is ${minAmount} HBAR.` };
  if (value > max + 1e-9)
    return {
      value: null,
      error:
        kind === "deposit"
          ? `Your wallet holds ${fmt(max)} HBAR.`
          : `Your share is worth ${fmt(max)} HBAR.`,
    };
  return { value, error: null };
}

export function AmountDialog({
  kind,
  vault,
  visitor,
  locked,
  onConfirm,
}: {
  kind: Kind;
  vault: Vault;
  visitor: Visitor;
  locked: boolean;
  onConfirm: (c: Confirmed) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const deposit = kind === "deposit";
  const shareValue = visitor.shares * vault.sharePrice;
  const max = Math.floor((deposit ? visitor.wallet : shareValue) * 100) / 100;
  const [raw, setRaw] = useState("");
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<"edit" | "sending" | (Confirmed & { after: number })>("edit");
  const result = check(raw, max, kind);
  const showError = result.error !== null && (tried || raw.trim() !== "");
  const amount = result.value ?? 0;
  const all = !deposit && amount >= max - 1e-9;
  const shares = all ? visitor.shares : amount / vault.sharePrice;
  const after = deposit ? visitor.shares + shares : visitor.shares - shares;
  const total = deposit ? vault.shares + shares : vault.shares - shares;
  const out = { hbar: amount * vault.mix, usdc: amount * (1 - vault.mix) * vault.price };
  const title = deposit ? "Deposit" : "Withdraw";

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (result.value === null || locked || state !== "edit") return;
    setState("sending");
    window.setTimeout(() => {
      const c: Confirmed = deposit
        ? { kind, hbar: amount, shares }
        : { kind: "withdraw", hbar: out.hbar, usdc: out.usdc, shares };
      onConfirm(c);
      setState({ ...c, after: after * vault.sharePrice });
    }, 1100);
  }

  const header = (
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
    </DialogHeader>
  );

  if (typeof state === "object") {
    return (
      <DialogContent
        footer={<DialogClose render={<Button className="w-full" autoFocus />}>Done</DialogClose>}
      >
        {header}
        <DialogBody className="flex flex-col items-start gap-3">
          <span className="grid size-9 place-items-center rounded-full bg-fg/5">
            <RiCheckLine className="size-5" />
          </span>
          <p className="type-body text-pretty tabular-nums">
            {state.kind === "deposit" ? (
              <>
                You deposited {fmt(state.hbar)} HBAR and received {fmt(state.shares, 2)} shares.
              </>
            ) : (
              <>
                You withdrew {fmt(state.hbar)} HBAR and {dollars(state.usdc)} USDC to your wallet
                for {fmt(state.shares, 2)} shares.
              </>
            )}{" "}
            Your share is now {fmt(state.after)} HBAR.
          </p>
        </DialogBody>
      </DialogContent>
    );
  }

  return (
    <DialogContent
      initialFocus={input}
      footer={
        <Button
          type="submit"
          form={`${id}-form`}
          className="w-full"
          loading={state === "sending"}
          disabled={locked}
        >
          {result.value === null ? title : `${title} ${fmt(amount)} HBAR`}
        </Button>
      }
    >
      {header}
      <DialogBody>
        <form id={`${id}-form`} noValidate onSubmit={submit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={`${id}-amount`} className="type-body-sm font-medium">
                {deposit ? "Amount" : "Amount of your share"}
              </label>
              <span className="type-caption text-fg-muted tabular-nums">
                {deposit
                  ? `Wallet ${fmt(visitor.wallet)} HBAR`
                  : `Your share ${fmt(shareValue)} HBAR`}
              </span>
            </div>
            <div
              className={cn(
                "flex h-11 items-center gap-2 rounded-xl pr-1.5 pl-3.5 inset-ring transition-shadow focus-within:inset-ring-2 forced-colors:border",
                showError
                  ? "inset-ring-fg focus-within:inset-ring-fg"
                  : "inset-ring-border-strong focus-within:inset-ring-accent",
              )}
            >
              <input
                ref={input}
                id={`${id}-amount`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={raw}
                disabled={state === "sending"}
                onChange={(e) => setRaw(e.target.value)}
                aria-invalid={showError || undefined}
                aria-describedby={showError ? `${id}-error` : undefined}
                className="min-w-0 flex-1 bg-transparent type-body-lg tabular-nums outline-none placeholder:text-fg-muted/50"
              />
              <span className="type-body-sm text-fg-muted">HBAR</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2.5"
                disabled={state === "sending" || max < minAmount}
                onClick={() => setRaw(max.toFixed(2))}
              >
                Max
              </Button>
            </div>
            {showError && (
              <p id={`${id}-error`} className="type-caption text-fg">
                {result.error}
              </p>
            )}
          </div>

          <dl className="flex flex-col gap-2 border-t border-border pt-4 type-body-sm tabular-nums">
            <Line label="You get">
              {result.value === null
                ? "–"
                : deposit
                  ? `${fmt(shares, 2)} shares`
                  : `${fmt(out.hbar)} HBAR + ${dollars(out.usdc)} USDC`}
            </Line>
            <Line label="Share price">{fmt(vault.sharePrice, 4)} HBAR</Line>
            <Line label="Your share after">
              {result.value === null
                ? "–"
                : `${fmt(after * vault.sharePrice)} HBAR · ${pct(after / total, 2)}`}
            </Line>
          </dl>

          {locked ? (
            <p className="flex items-center gap-1.5 type-caption text-fg-muted">
              <RiLockLine className="size-3.5 shrink-0" />
              Closed while the round waits. Open again at {opensAgainAt}.
            </p>
          ) : (
            <p className="type-caption text-pretty text-fg-muted">
              {deposit
                ? "You share the vault's gains and losses against holding, after the agents' 20% of a profit and the bonds' first loss. "
                : "You are paid in the vault's mix right now. "}
              <Link
                href={deposit ? "/docs/profit-and-first-loss" : "/docs/the-vault"}
                className="text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
              >
                {deposit ? "Profit and first loss" : "The vault"}
              </Link>
            </p>
          )}
        </form>
      </DialogBody>
    </DialogContent>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
