"use client";

import { Button } from "@repo/ui/button";
import { useState } from "react";
import { useLive } from "./data";

export function Action({
  label,
  run,
  disabled,
  variant,
  hint,
}: {
  label: string;
  run: () => Promise<unknown>;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  hint?: string;
}) {
  const { refresh } = useLive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const click = async () => {
    setBusy(true);
    setError("");
    try {
      await run();
      await refresh();
    } catch (e) {
      setError(((e as Error).message ?? "Failed").slice(0, 140));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="flex flex-col items-start gap-1.5">
      <Button size="sm" variant={variant} loading={busy} disabled={disabled} onClick={click} fill={variant ? undefined : "var(--color-rose-800)"}>
        {label}
      </Button>
      {(error || hint) && <span className={error ? "type-caption text-danger" : "type-caption text-fg-muted"}>{error || hint}</span>}
    </span>
  );
}
