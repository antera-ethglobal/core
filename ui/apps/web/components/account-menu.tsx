"use client";

import { cn } from "@repo/ui/cn";
import { useState } from "react";
import { useWallet } from "./live/wallet";
import { sidebarLabel } from "./sidebar-motion";

export function AccountMenu({ folded }: { folded: boolean }) {
  const { account, connect } = useWallet();
  const [error, setError] = useState("");
  const label = account ? `${account.slice(0, 6)}…${account.slice(-4)}` : "Connect wallet";
  return (
    <button
      type="button"
      aria-label={folded ? label : undefined}
      title={error || undefined}
      onClick={() => connect().then(() => setError("")).catch((e: Error) => setError(e.message))}
      className="flex w-full items-center gap-2.5 overflow-hidden rounded-xl p-1 text-left text-fg transition-colors hover:bg-rose-800/5"
    >
      <span className="size-8 shrink-0 rounded-full bg-[conic-gradient(var(--color-rose-300),var(--color-rose-800),var(--color-amber-300),var(--color-rose-300))]" />
      <span className={cn("flex w-[170px] shrink-0 flex-col leading-tight", sidebarLabel)}>
        <span className="truncate type-body-sm font-medium">{label}</span>
        <span className="truncate type-caption text-fg-muted">{error || "Hedera testnet"}</span>
      </span>
    </button>
  );
}
