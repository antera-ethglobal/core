"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { RiCheckLine } from "@repo/ui/icons";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { hbar, pct } from "@/components/rounds/mock";
import { type Agent, minBacking, nextRound } from "./mock";
import { n } from "./parts";

function problemOf(text: string, balance: number) {
  const value = text.trim();
  if (value === "") return "Enter how much HBAR to back with.";
  if (!/^\d*\.?\d*$/.test(value) || value === ".") return "Enter a number, like 50 or 12.5.";
  if ((value.split(".")[1] ?? "").length > 8) return "HBAR has at most 8 decimals.";
  const amount = Number(value);
  if (amount < minBacking) return `Back with at least ${minBacking} HBAR.`;
  if (amount > balance) return `Your wallet holds ${hbar(balance)} HBAR.`;
  return null;
}

export function BackForm({
  agent,
  balance,
  onBack,
}: {
  agent: Agent;
  balance: number;
  onBack: (amount: number) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (sent !== null) more.current?.focus();
  }, [sent]);

  const problem = problemOf(text, balance);
  const showProblem = checked && problem !== null;
  const amount = problem === null ? Number(text) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    setChecked(true);
    if (problem !== null) {
      input.current?.focus();
      return;
    }
    setSending(true);
    timer.current = setTimeout(() => {
      onBack(amount!);
      setSending(false);
      setSent(amount);
      setText("");
      setChecked(false);
    }, 1200);
  }

  if (sent !== null) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <p className="flex items-start gap-2 type-body-sm">
          <RiCheckLine className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
          <span>
            You back {agent.name} with <b className="font-medium">{hbar(sent)} HBAR</b>. It joins
            the bond when round {n(nextRound)} opens.
          </span>
        </p>
        <Button
          ref={more}
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => {
            setSent(null);
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          Back with more
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-3"
      aria-labelledby={`${id}-title`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`${id}-title`} className="type-heading-sm">
          Back {agent.name}
        </h3>
        <span className="type-caption text-fg-muted tabular-nums">Wallet {hbar(balance)} HBAR</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-amount`} className="sr-only">
          Amount in HBAR
        </label>
        <div
          className={cn(
            "flex h-10 items-center gap-2 rounded-lg bg-surface pr-1.5 pl-3 inset-ring transition-shadow focus-within:inset-ring-2 forced-colors:border",
            showProblem
              ? "inset-ring-danger"
              : "inset-ring-border-strong focus-within:inset-ring-neutral-500",
          )}
        >
          <input
            ref={input}
            id={`${id}-amount`}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={text}
            disabled={sending}
            aria-invalid={showProblem || undefined}
            aria-describedby={`${id}-help`}
            onChange={(e) => setText(e.target.value.replace(",", "."))}
            onBlur={() => text !== "" && setChecked(true)}
            className="h-full min-w-0 flex-1 bg-transparent type-body tabular-nums outline-none placeholder:text-neutral-500 disabled:text-fg-muted"
          />
          <span className="type-body-sm text-fg-muted">HBAR</span>
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              setText(String(Math.floor(balance * 10) / 10));
              setChecked(true);
              input.current?.focus();
            }}
            className="h-7 rounded-md px-2 type-caption font-medium text-fg-muted transition-colors hover:bg-fg/5 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          >
            Max
          </button>
        </div>
        <p
          id={`${id}-help`}
          aria-live="polite"
          className={cn(
            "min-h-[1.0125rem] type-caption tabular-nums",
            showProblem ? "text-danger" : "text-fg-muted",
          )}
        >
          {showProblem
            ? problem
            : amount !== null
              ? `Bond ${hbar(agent.bond + amount)} HBAR from round ${n(nextRound)}, ${pct(amount / (agent.bond + amount), 1)} of it yours.`
              : `At least ${minBacking} HBAR.`}
        </p>
      </div>

      <Button type="submit" loading={sending} className="w-full">
        {amount !== null ? `Back with ${hbar(amount)} HBAR` : "Back"}
      </Button>
      <p className="type-caption text-pretty text-fg-muted">
        Your HBAR gains and loses with {agent.name}&rsquo;s score, and the bond pays for a vault
        loss before depositors do.
      </p>
    </form>
  );
}
