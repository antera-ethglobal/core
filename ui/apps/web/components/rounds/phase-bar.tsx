"use client";

import { cn } from "@repo/ui/cn";
import { type Phase, phases } from "./mock";

export function PhaseBar({ phase, onChange }: { phase: Phase; onChange: (phase: Phase) => void }) {
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-lg bg-neutral-800 p-1 font-mono text-xs text-white shadow-lg">
      {phases.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => {
            onChange(p);
            const url = new URL(window.location.href);
            url.searchParams.set("phase", p.toLowerCase());
            window.history.replaceState(null, "", url);
          }}
          className={cn(
            "rounded px-2 py-1",
            p === phase ? "bg-white text-neutral-800" : "hover:bg-white/10",
          )}
        >
          {p}
        </button>
      ))}
    </div>
  );
}
