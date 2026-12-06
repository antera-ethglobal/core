"use client";

import { Button } from "@repo/ui/button";
import { RiCheckLine } from "@repo/ui/icons";
import { useEffect, useState } from "react";
import { HcsLink } from "@/components/rounds/lib";
import { round } from "@/components/rounds/mock";
import { n, pct } from "@/components/vault/format";
import { liveForecast, revealCloses } from "./mock";

type Step = "idle" | "signing" | "sending" | "done";

export function RevealLine({
  revealed,
  onRevealed,
}: {
  revealed: boolean;
  onRevealed: () => void;
}) {
  const [step, setStep] = useState<Step>(revealed ? "done" : "idle");

  useEffect(() => {
    if (step === "signing") {
      const t = setTimeout(() => setStep("sending"), 1400);
      return () => clearTimeout(t);
    }
    if (step === "sending") {
      const t = setTimeout(() => {
        setStep("done");
        onRevealed();
      }, 900);
      return () => clearTimeout(t);
    }
  }, [step, onRevealed]);

  const busy = step === "signing" || step === "sending";

  return (
    <div
      role="status"
      className="flex min-h-[3.25rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border py-2.5 type-body-sm"
    >
      {step === "done" ? (
        <p className="flex flex-wrap items-center gap-x-1.5 text-fg-muted">
          <RiCheckLine className="size-4 text-fg" aria-hidden />
          <span className="text-fg">Revealed</span>
          <span className="tabular-nums">
            {pct(liveForecast.p, 0)} in round {n(round.n)}, {liveForecast.bond} HBAR bond.
          </span>
          <HcsLink />
        </p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-1.5 text-fg-muted">
            <span aria-hidden className="size-1.5 rounded-full bg-accent" />
            <span className="text-fg">1 forecast to reveal</span>
            <span aria-hidden className="max-sm:hidden">
              ·
            </span>
            <span className="tabular-nums max-sm:basis-full">
              {step === "signing"
                ? "Sign the message in your wallet to open the seal"
                : step === "sending"
                  ? "Sending the reveal to the contract"
                  : `Round ${n(round.n)}, ${liveForecast.bond} HBAR bond. Reveal by ${revealCloses} or the bond goes to the vault.`}
            </span>
          </p>
          <div className="flex items-center gap-1">
            {step === "signing" && (
              <Button size="sm" variant="ghost" onClick={() => setStep("idle")}>
                Cancel
              </Button>
            )}
            <Button size="sm" loading={busy} onClick={() => setStep("signing")}>
              Reveal
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
