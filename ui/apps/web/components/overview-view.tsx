"use client";

import { link, ROUNDS, scoreboard } from "../lib/live";
import { useLive, Waiting } from "./live/data";
import { Figure, HcsLink, SectionHead, signed, tone } from "./rounds/lib";

const score = (v: number | null) => (v === null ? "—" : v.toFixed(3));

export function OverviewView() {
  const { state, error } = useLive();
  if (!state) return <Waiting error={error} />;
  const b = scoreboard(state.rounds);
  return (
    <div className="flex flex-col gap-12 px-6 pt-1 pb-28">
      <section className="flex flex-col gap-4">
        <SectionHead title="Who forecasts better">last {b.rounds} settled rounds</SectionHead>
        <dl className="grid grid-cols-2 gap-y-5 md:grid-cols-4">
          <Figure label="Crowd" value={score(b.crowd)} />
          <Figure label={`Judge, ${b.judgedRounds} rounds`} value={score(b.judgeOnJudged)} />
          <Figure label="Final decision" value={score(b.final)} />
          <Figure label="Vault vs holding" value={signed(b.vaultVsHold)} unit="HBAR" className={tone(b.vaultVsHold)} />
        </dl>
        <p className="max-w-[68ch] type-caption text-fg-muted">
          Brier score: 1.000 is perfect and 0.750 is what always saying 50% earns. A handful of rounds is too few to prove skill.
        </p>
      </section>
      <section className="flex flex-col gap-4">
        <SectionHead title="On chain">
          <HcsLink href={link("contract", ROUNDS.contractId)}>Contract {ROUNDS.contractId}</HcsLink>
        </SectionHead>
        <dl className="grid grid-cols-2 gap-y-5 md:grid-cols-4">
          <Figure label="Current round" value={state.roundId} />
          <Figure label="Records on HCS" value={state.hcsCount} />
          <Figure label="In the vault" value={state.nav.toFixed(2)} unit="HBAR" />
          <Figure label="Loop" value={state.running ? "Running" : "Paused"} />
        </dl>
      </section>
    </div>
  );
}
