"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { RiLockLine } from "@repo/ui/icons";
import { Hint } from "@/components/rounds/lib";
import type { Kind } from "./amount-dialog";
import { dollars, fmt, pct, signed, tone } from "./format";
import { opensAgainAt, type Vault, type Visitor } from "./mock";

export function Share({
  vault,
  visitor,
  locked,
  onOpen,
}: {
  vault: Vault;
  visitor: Visitor;
  locked: boolean;
  onOpen: (kind: Kind) => void;
}) {
  const value = visitor.shares * vault.sharePrice;
  const gain = value - visitor.deposited;
  const has = visitor.shares > 0.0001;

  return (
    <section
      aria-labelledby="vault-share"
      className="flex flex-col border-border lg:border-l lg:pl-8"
    >
      <h2 id="vault-share" className="type-heading-sm">
        Your share
      </h2>
      <p className="mt-5 flex items-baseline gap-1.5 type-heading-lg leading-none tabular-nums">
        {fmt(value)}
        <span className="type-body-sm text-fg-muted">HBAR</span>
      </p>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 type-caption text-fg-muted tabular-nums">
        {has ? (
          <>
            <span>{pct(visitor.shares / vault.shares, 2)} of the vault</span>
            <span aria-hidden>·</span>
            <Hint
              label={
                <>
                  {fmt(visitor.shares, 2)} shares at {fmt(vault.sharePrice, 4)} HBAR. You put in{" "}
                  {fmt(visitor.deposited)} HBAR; today it is {fmt(value * vault.mix)} HBAR and{" "}
                  {dollars(value * (1 - vault.mix) * vault.price)} USDC.
                </>
              }
              align="end"
            >
              <span
                className={cn(
                  "cursor-default underline decoration-dotted underline-offset-2",
                  tone(gain),
                )}
              >
                {signed(gain)} HBAR
              </span>
            </Hint>
          </>
        ) : (
          <span>You hold no shares</span>
        )}
      </p>

      <div className="mt-5 flex gap-2">
        <Button
          size="sm"
          className="flex-1 lg:flex-none"
          disabled={locked}
          startIcon={locked ? <RiLockLine /> : undefined}
          onClick={() => onOpen("deposit")}
        >
          Deposit
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="flex-1 lg:flex-none"
          disabled={locked || !has}
          startIcon={locked ? <RiLockLine /> : undefined}
          onClick={() => onOpen("withdraw")}
        >
          Withdraw
        </Button>
      </div>
      <p className="mt-3 type-caption text-fg-muted tabular-nums">
        {locked
          ? `Closed while the round waits. Open again at ${opensAgainAt}.`
          : `Wallet ${fmt(visitor.wallet)} HBAR${visitor.walletUsdc > 0 ? ` · ${dollars(visitor.walletUsdc)} USDC` : ""}`}
      </p>
    </section>
  );
}
