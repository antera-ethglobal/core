"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { RiArrowRightUpLine, RiCloseLine, RiQuillPenLine } from "@repo/ui/icons";
import Link from "next/link";
import { useState } from "react";

export function AgentCard({ onHidden }: { onHidden: () => void }) {
  const [leaving, setLeaving] = useState(false);
  return (
    <div
      onTransitionEnd={(e) => {
        if (leaving && e.target === e.currentTarget && e.propertyName === "opacity") onHidden();
      }}
      className={cn(
        "relative flex origin-bottom flex-col gap-2.5 rounded-xl bg-surface p-3.5 shadow-[0_1px_2px_rgb(79_1_25/0.08),0_0_0_1px_rgb(79_1_25/0.06)] transition-[opacity,scale,translate] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-opacity",
        leaving &&
          "pointer-events-none translate-y-3 scale-95 opacity-0 motion-reduce:translate-y-0 motion-reduce:scale-100",
      )}
    >
      <button
        type="button"
        aria-label="Hide"
        onClick={() => setLeaving(true)}
        className="absolute top-2 right-2 grid size-6 place-items-center rounded-full text-fg-muted/60 hover:bg-fg/5 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        <RiCloseLine className="size-4" />
      </button>
      <span className="flex items-center gap-2 type-body-sm font-medium text-rose-800">
        <RiQuillPenLine className="size-4" />
        Write an agent
      </span>
      <p className="pr-2 type-caption text-pretty text-fg-muted">
        Describe a strategy in plain words, post a bond and let it trade.
      </p>
      <Button
        size="sm"
        fill="var(--color-rose-800)"
        endIcon={<RiArrowRightUpLine />}
        className="self-end"
        render={<Link href="/app/build" />}
        nativeButton={false}
      >
        Start writing
      </Button>
    </div>
  );
}
