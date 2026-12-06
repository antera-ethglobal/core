"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { commitmentOf, encode, recoverProb, ROUNDS, saltOf, secretMessage, type State } from "../../lib/live";
import { Action } from "../live/action";
import { useWallet } from "../live/wallet";
import { amount, countdown, hm } from "./lib";
import type { Stage } from "./stage";

export function useReveal(s: State | null, stage: Stage) {
  const { account, send, sign } = useWallet();
  const asked = useRef(0);
  const reveal = useCallback(async () => {
    const salt = saltOf(await sign(secretMessage(s!.roundId)));
    const prob = recoverProb(s!.roundId, account, salt, s!.mine!.commitHash!);
    if (prob === null) throw new Error("This wallet's secret does not match the sealed forecast.");
    return send({ to: ROUNDS.address, data: encode("reveal", [BigInt(prob), salt]) });
  }, [s, account, send, sign]);
  const due = Boolean(s && stage.key === "Reveal" && s.mine?.sealed && !s.mine.revealed);
  useEffect(() => {
    if (!due || !s || asked.current === s.roundId) return;
    asked.current = s.roundId;
    reveal().catch(() => {});
  }, [due, s, reveal]);
  return reveal;
}

const back = (bond: number, p: number, up: boolean) => bond * (1 + (1 - ((up ? 1 : 0) - p) ** 2) - 0.75);

export function Forecast({ s, stage, now, reveal }: { s: State; stage: Stage; now: number; reveal: () => Promise<unknown> }) {
  const { account, available, connect, send, sign } = useWallet();
  const [prob, setProb] = useState(60);
  const [bond, setBond] = useState(String(s.rules.minBond));
  const me = s.mine;
  const call = (name: string) => () => send({ to: ROUNDS.address, data: encode(name) });
  const seal = async () => {
    if (!me?.joined) await send({ to: ROUNDS.address, data: encode("join") });
    const salt = saltOf(await sign(secretMessage(s.roundId)));
    return send({ to: ROUNDS.address, data: encode("commit", [commitmentOf(s.roundId, account, prob * 100, salt)]), value: bond });
  };

  if (!available)
    return (
      <p className="type-body-sm text-fg-muted">
        Install a browser wallet such as MetaMask and get free test HBAR from portal.hedera.com, then reload this page.
      </p>
    );
  if (!account || !me) return <Action label="Connect wallet" run={connect} hint="Hedera Testnet is added to your wallet if it is missing." />;

  return (
    <div className="flex flex-col gap-5 type-body-sm">
      <p className="type-caption text-fg-muted">
        Track record {amount(me.reputation)} · to collect {amount(me.pending, 4)} HBAR
      </p>
      {stage.key === "Asleep" ? (
        <Action label="Start the next round" run={call("start")} />
      ) : stage.key === "Seal" && !me.sealed ? (
        <>
          <label className="flex flex-col gap-2">
            <span>Chance HBAR is higher: {prob}%</span>
            <input type="range" min="10" max="90" value={prob} onChange={(e) => setProb(Number(e.target.value))} className="accent-rose-800" />
          </label>
          <label className="flex items-center gap-2">
            <input value={bond} onChange={(e) => setBond(e.target.value)} inputMode="decimal" className="h-9 w-28 rounded-full px-3.5 tabular-nums inset-ring inset-ring-border-strong" />
            <span className="text-fg-muted">HBAR bond, at least {s.rules.minBond}</span>
          </label>
          <p className="type-caption text-fg-muted tabular-nums">
            If HBAR rises about {amount(back(Number(bond) || 0, prob / 100, true))} HBAR comes back, if it falls about{" "}
            {amount(back(Number(bond) || 0, prob / 100, false))} HBAR. The real figure depends on the round average.
          </p>
          <Action label="Seal my forecast" run={seal} disabled={!(Number(bond) >= s.rules.minBond)} />
        </>
      ) : stage.key === "Reveal" && me.sealed && !me.revealed ? (
        <Action label="Reveal my forecast" run={reveal} hint={`Closes in ${countdown(s.revealEnd - now)}. An unrevealed bond goes to the vault.`} />
      ) : me.sealed && !me.revealed ? (
        <p>Sealed. Reveal opens in {countdown(s.commitEnd - now)}. Keep this tab open or come back with the same wallet.</p>
      ) : me.revealed ? (
        <p>Your forecast is in. The result comes when Hedera settles the round.</p>
      ) : (
        <p>This round is past its sealing window. The next one opens after {hm(s.settleAfter || s.decideAt)}.</p>
      )}
      {me.pending > 0 && <Action variant="secondary" label={`Collect ${amount(me.pending, 4)} HBAR`} run={call("claim")} />}
    </div>
  );
}
