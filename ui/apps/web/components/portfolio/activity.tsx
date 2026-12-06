"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowRightSLine } from "@repo/ui/icons";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@repo/ui/sheet";
import Link from "next/link";
import { useState } from "react";
import { signed } from "@/components/rounds/lib";
import { fmt, tone } from "@/components/vault/format";
import { type Activity, dayLabel, type Kind, todayIndex, visitor } from "./mock";

const filters: { id: Kind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "vault", label: "Vault" },
  { id: "backings", label: "Backings" },
  { id: "forecasts", label: "Forecasts" },
];

export function ActivitySheet({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: Activity[];
}) {
  const [filter, setFilter] = useState<Kind | "all">("all");
  const shown = items.filter((a) => filter === "all" || a.kind === filter);
  const days = [...new Set(shown.map((a) => a.d))];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>All activity</SheetTitle>
          <p className="type-caption text-fg-muted">
            {visitor.name} · <span className="font-mono">{visitor.account}</span> · amounts in HBAR
          </p>
        </SheetHeader>
        <div className="px-5 pb-3">
          <div
            role="group"
            aria-label="Show"
            className="flex w-fit gap-0.5 rounded-full bg-fg/5 p-0.5"
          >
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "h-7 rounded-full px-3 type-caption font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  filter === f.id
                    ? "bg-surface text-fg shadow-[0_1px_2px_rgb(0_0_0/0.08)] inset-ring inset-ring-border"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <SheetBody>
          {days.map((d) => (
            <section
              key={d}
              aria-label={d === todayIndex ? "Today" : dayLabel(d)}
              className="mt-4 first:mt-1"
            >
              <h3 className="type-caption font-medium text-fg-muted">
                {d === todayIndex ? "Today" : dayLabel(d)}
              </h3>
              <ol className="mt-1 flex flex-col">
                {shown
                  .filter((a) => a.d === d)
                  .map((a) => (
                    <li key={a.key} className="border-b border-border last:border-b-0">
                      <Entry item={a} />
                    </li>
                  ))}
              </ol>
            </section>
          ))}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

function Entry({ item: a }: { item: Activity }) {
  const body = (
    <>
      <span className="w-10 shrink-0 pt-px type-caption text-fg-muted tabular-nums">{a.time}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-body-sm text-fg">{a.title}</span>
        <span className="type-caption text-fg-muted tabular-nums">{a.detail}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end type-body-sm tabular-nums">
        {a.money === "result" ? (
          <span className={Math.abs(a.amount) < 0.05 ? "text-fg-muted" : tone(a.amount)}>
            {Math.abs(a.amount) < 0.05 ? "0.0" : signed(a.amount)}
          </span>
        ) : a.amount > 0 ? (
          <span>{fmt(a.amount)}</span>
        ) : null}
        {a.pending && <span className="type-caption text-fg-muted">if now</span>}
      </span>
      <span className="flex w-4 shrink-0 justify-end pt-0.5 text-fg-muted">
        {a.href && <RiArrowRightSLine className="size-4" aria-hidden />}
      </span>
    </>
  );
  const cls = "flex items-start gap-3 py-2.5";
  if (!a.href) return <div className={cls}>{body}</div>;
  const external = a.href.startsWith("http");
  return (
    <Link
      href={a.href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className={cn(
        cls,
        "-mx-2 rounded-md px-2 transition-colors hover:bg-fg/5 focus-visible:outline-2 focus-visible:outline-accent",
      )}
    >
      {body}
    </Link>
  );
}
