"use client";

import { Dialog } from "@repo/ui/dialog";
import Link from "next/link";
import { useState } from "react";
import type { Phase } from "@/components/rounds/mock";
import { PhaseBar } from "@/components/rounds/phase-bar";
import { AmountDialog, type Confirmed, type Kind } from "./amount-dialog";
import { Balance } from "./balance";
import { type Moves, noMoves, startingVisitor, type Visitor, vaultAt } from "./mock";
import { Rows } from "./rows";
import { Share } from "./share";

const link =
  "text-fg-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg hover:decoration-fg-muted";

export function VaultView({ initialPhase }: { initialPhase: Phase }) {
  const [phase, setPhase] = useState(initialPhase);
  const locked = phase === "Wait";
  const [moves, setMoves] = useState<Moves>(noMoves);
  const [visitor, setVisitor] = useState<Visitor>(startingVisitor);
  const [dialog, setDialog] = useState({ kind: "deposit" as Kind, open: false, opening: 0 });
  const vault = vaultAt(phase, moves);

  function confirm(c: Confirmed) {
    if (c.kind === "deposit") {
      setMoves((m) => ({ ...m, hbar: m.hbar + c.hbar, shares: m.shares + c.shares }));
      setVisitor((v) => ({
        ...v,
        shares: v.shares + c.shares,
        deposited: v.deposited + c.hbar,
        wallet: v.wallet - c.hbar,
      }));
    } else {
      setMoves((m) => ({
        hbar: m.hbar - c.hbar,
        usdc: m.usdc - c.usdc,
        shares: m.shares - c.shares,
      }));
      setVisitor((v) => {
        const left = Math.max(0, v.shares - c.shares);
        return {
          shares: left < 1e-6 ? 0 : left,
          deposited: v.shares > 0 ? (v.deposited * left) / v.shares : 0,
          wallet: v.wallet + c.hbar,
          walletUsdc: v.walletUsdc + c.usdc,
        };
      });
    }
  }

  return (
    <div className="flex flex-col gap-10 px-6 pt-1 pb-28">
      <div className="grid items-start gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Balance phase={phase} vault={vault} />
        <Share
          vault={vault}
          visitor={visitor}
          locked={locked}
          onOpen={(kind) => setDialog((d) => ({ kind, open: true, opening: d.opening + 1 }))}
        />
      </div>
      <Rows phase={phase} vault={vault} />
      <p className="type-caption text-fg-muted">
        The vault&rsquo;s rules are in the docs:{" "}
        <Link href="/docs/the-vault" className={link}>
          The vault
        </Link>{" "}
        and{" "}
        <Link href="/docs/profit-and-first-loss" className={link}>
          Profit and first loss
        </Link>
        . Its trades are on the{" "}
        <Link href="/app/rounds" className={link}>
          rounds
        </Link>
        .
      </p>
      <Dialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}>
        <AmountDialog
          key={dialog.opening}
          kind={dialog.kind}
          vault={vault}
          visitor={visitor}
          locked={locked}
          onConfirm={confirm}
        />
      </Dialog>
      <PhaseBar phase={phase} onChange={setPhase} />
    </div>
  );
}
