"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowRightUpLine } from "@repo/ui/icons";
import { type ReactNode, useEffect, useRef, useState } from "react";

export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
export const amount = (x: number, digits = 2) =>
  x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const signed = (x: number, digits = 3) => `${x >= 0 ? "+" : "−"}${amount(Math.abs(x), digits)}`;
export const tone = (x: number) => (x > 0 ? "text-success" : x < 0 ? "text-danger" : "text-fg-muted");
export const hm = (sec: number) => new Date(sec * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const countdown = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`;

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function HcsLink({ children = "HCS record", href, className }: { children?: ReactNode; href: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center gap-0.5 text-fg-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg hover:decoration-fg-muted",
        className,
      )}
    >
      {children}
      <RiArrowRightUpLine className="size-3.5" />
    </a>
  );
}

export function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 className="type-heading-sm">{title}</h3>
      {children && <span className="type-caption text-fg-muted tabular-nums">{children}</span>}
    </div>
  );
}

export function Figure({ label, value, unit, className }: { label: string; value: ReactNode; unit?: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="type-caption text-fg-muted">{label}</dt>
      <dd className={cn("flex items-baseline gap-1.5 type-heading-lg leading-none whitespace-nowrap tabular-nums", className)}>
        {value}
        {unit && <span className="type-body-sm text-fg-muted">{unit}</span>}
      </dd>
    </div>
  );
}
