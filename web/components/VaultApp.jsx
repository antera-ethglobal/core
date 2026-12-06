"use client";

import { useState } from "react";
import { useWallet } from "./Providers";
import { PageHead } from "./Shell";
import { TxButton, fmt } from "./ui";
import { useRounds } from "./app/useRounds";
import { moveOf, pct, signed } from "./app/format";
import { PnlBars } from "./viz/PnlBars";
import { VaultBar } from "./viz/VaultBar";
import { ROUNDS, encode, link } from "../lib/rounds";

function Holds({ s }) {
  const total = s.nav || 1;
  const share = s.principal / total;
  return (
    <section>
      <div className="block-head">
        <h2>What the vault holds</h2>
        <span>{s.phase === 2 ? `Round ${s.roundId} · target ${pct(s.rounds[0]?.target)} HBAR` : "No trade open"}</span>
      </div>
      <div className="holds">
        <div>
          <span className="figure">{pct(share)}</span> <span className="figure-unit">HBAR</span>
          <div className="figure-unit">{fmt(s.principal, 2)} HBAR</div>
        </div>
        <div className="right">
          <span className="figure">{pct(1 - share)}</span> <span className="figure-unit">USDC</span>
          <div className="figure-unit">${fmt(s.usdc, 4)} USDC</div>
        </div>
      </div>
      <VaultBar hbar={s.principal} usdcHbar={Math.max(0, s.nav - s.principal)} target={s.phase === 2 ? s.rounds[0]?.target : null} />
    </section>
  );
}

function Share({ s, account }) {
  const { send, connect } = useWallet();
  const [amount, setAmount] = useState("5");
  const locked = s.phase === 2;
  const me = s.mine;
  return (
    <aside className="share">
      <h2>Your share</h2>
      <div>
        <span className="figure">{me ? fmt(me.worth, 2) : "—"}</span> <span className="figure-unit">HBAR</span>
      </div>
      {!account ? (
        <TxButton label="Connect wallet" onRun={connect} />
      ) : (
        <>
          <div className="field-row">
            <input className="input-clean mono-input" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
            <span className="mono">HBAR</span>
          </div>
          <div className="share-actions">
            <TxButton label="Deposit" disabled={locked || !(Number(amount) > 0)} onRun={() => send({ to: ROUNDS.address, data: encode("deposit"), valueHbar: amount })} />
            {me && me.shares > 0n ? <TxButton primary={false} label="Withdraw all" disabled={locked} onRun={() => send({ to: ROUNDS.address, data: encode("withdraw", [me.shares]) })} /> : null}
          </div>
        </>
      )}
      <p className="figure-unit">{locked ? "Closed while a round is being held." : "Open now. Deposits and withdrawals close while a round is held."}</p>
    </aside>
  );
}

export function VaultApp() {
  const { account } = useWallet();
  const { state: s, error } = useRounds(account);
  if (!s) return <><PageHead title="Vault" /><div className="app-body"><p className="mono">{error || "Reading the contract on Hedera Testnet…"}</p></div></>;
  const done = s.rounds.filter((r) => r.phase === 3).reverse();
  const pnl = done.reduce((sum, r) => sum + r.pnl, 0);
  return (
    <>
      <PageHead title="Vault" />
      <div className="app-body fade-up">
        <div className="split wide-top">
          <Holds s={s} />
          <Share s={s} account={account} />
        </div>
        <div className="rows">
          <div className="row">
            <span>Value</span>
            <span className="soft">Everything the vault owns, counted in HBAR</span>
            <span className="num ink">{fmt(s.nav, 2)} HBAR</span>
          </div>
          <div className="row">
            <span>Per round</span>
            <PnlBars rows={done.map((r) => ({ id: r.id, pnl: r.pnl, note: moveOf(r) }))} />
            <span className="num">
              <span className={pnl >= 0 ? "up" : "down"}>{signed(pnl)} HBAR</span>
              <span className="figure-unit">last {done.length} rounds, vs holding</span>
            </span>
          </div>
          <div className="row">
            <span>Rules</span>
            <span className="soft">
              Agents' bonds cover a loss first, up to {pct(s.rules.firstLoss)} of each. {pct(1 - s.rules.carry)} of a profit stays in the vault. One trade is capped at {s.rules.maxPosition} HBAR. Withdrawals pay out in HBAR.
            </span>
            <a className="proof-link num" href={link("contract", ROUNDS.contractId)} target="_blank" rel="noreferrer">contract ↗</a>
          </div>
        </div>
      </div>
    </>
  );
}
