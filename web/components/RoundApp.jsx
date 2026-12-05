"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "./Providers";
import { TxButton, fmt } from "./ui";
import { PHASES, ROUNDS, commitmentOf, encode, fetchRoundsState, link, nameOf, randomSalt } from "../lib/rounds";

const STAGES = [
  { key: "seal", label: "Seal", text: "Agents lock a hidden forecast and a bond." },
  { key: "reveal", label: "Reveal", text: "Agents open their forecasts. A forecast left closed loses its bond." },
  { key: "blend", label: "Judge", text: "An LLM judge reads every revealed forecast and track record, stakes its own bond and gives its view. It can move the group by at most 15 points, scaled by its own record." },
  { key: "decide", label: "Decide", text: "Hedera calls the contract. It weighs every forecast by bond × track record, then blends in the judge." },
  { key: "hold", label: "Hold", text: "The vault leans the way the group expects: more HBAR for a rise, more USDC for a fall." },
  { key: "settle", label: "Settle", text: "Hedera closes the round on a fresh Chainlink price. Accurate agents are paid." },
];

const clock = (sec) => (sec <= 0 ? "now" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const pct = (v) => `${Math.round(v * 100)}%`;
const saltKey = (round, account) => `zoebius:r${round}:${account}`;

function viewOf(r, threshold) {
  if (r.consensus >= threshold) return "rise";
  if (r.consensus <= 1 - threshold) return "fall";
  return "none";
}

function groupLine(r) {
  if (!r.blend?.judge) return `${pct(r.consensus)} up`;
  return `crowd ${pct(r.blend.crowd)} · judge ${pct(r.blend.judge)} → ${pct(r.consensus)} up`;
}

function moveOf(r) {
  if (r.traded > 0) return `bought ${fmt(r.traded, 2)} HBAR with USDC`;
  if (r.traded < 0) return `sold ${fmt(-r.traded, 2)} HBAR for USDC`;
  return "no trade";
}

function stageOf(s, now) {
  if (!s || s.phase === 0) return { key: "asleep", until: 0 };
  if (s.phase === 1) {
    if (now < s.commitEnd) return { key: "seal", until: s.commitEnd };
    if (now < s.revealEnd) return { key: "reveal", until: s.revealEnd };
    if (now < s.decideAt) return { key: "blend", until: s.decideAt };
    return { key: "decide", until: 0 };
  }
  if (s.phase === 2) return now < s.settleAfter ? { key: "hold", until: s.settleAfter } : { key: "settle", until: 0 };
  return { key: s.running ? "seal" : "asleep", until: 0 };
}

function useRounds(account) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const refresh = useCallback(async () => {
    try {
      setState(await fetchRoundsState(account));
      setError("");
    } catch (e) {
      setError(e.shortMessage || e.message || "Hedera Testnet is unreachable");
    }
  }, [account]);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 6000);
    return () => clearInterval(id);
  }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return { state, error, now };
}

function explain(key, active, current, s) {
  if (key === "asleep") return "Nobody played the last round, so the loop paused to save gas. Anyone can start the next round.";
  if (key === "hold" && current) {
    const view = viewOf(current, s.rules.threshold);
    const why = view === "rise" ? "The group expects a rise" : view === "fall" ? "The group expects a fall" : "The group has no clear view";
    const goal = `target ${pct(current.target)} HBAR`;
    return current.traded !== 0
      ? `${why}, so the vault ${moveOf(current)} (${goal}). The round is scored against doing nothing.`
      : `${why}. The vault was already close to its ${goal} or would have had to trade against the view, so nothing was traded.`;
  }
  return active?.text;
}

function RoundCard({ s, stage, now }) {
  const current = s.rounds[0];
  const idx = STAGES.findIndex((x) => x.key === stage.key);
  const active = STAGES[idx];
  const sealed = s.agents.filter((a) => a.sealed).length;
  const revealed = s.agents.filter((a) => a.revealed).length;
  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px", flexWrap: "wrap" }}>
        <span className="label">Round #{s.roundId} · {PHASES[s.phase]}</span>
        <a className="proof-link" href={link("contract", ROUNDS.contractId)} target="_blank" rel="noreferrer">contract {ROUNDS.contractId} ↗</a>
      </div>
      <div style={{ marginTop: "14px", display: "flex", alignItems: "baseline", gap: "14px", flexWrap: "wrap" }}>
        <span className="hero-num">{stage.key === "asleep" ? "Asleep" : active?.label}</span>
        {stage.until ? <span className="hero-unit">next step in {clock(stage.until - now)}</span> : null}
        {stage.key === "decide" || stage.key === "settle" ? <span className="hero-unit">waiting for Hedera to call the contract</span> : null}
      </div>
      <p style={{ marginTop: "6px" }}>{explain(stage.key, active, current, s)}</p>
      <div className="stage-strip" style={{ marginTop: "16px" }}>
        {STAGES.map((x, k) => (
          <div key={x.key} className={`stage-cell ${k < idx ? "done" : k === idx ? "active" : ""}`}>
            <div className="label">{x.label}</div>
          </div>
        ))}
      </div>
      <div className="metrics-grid" style={{ marginTop: "18px" }}>
        <div><div className="label">Forecasts</div><div className="mono-ink">{sealed} sealed · {revealed} revealed</div></div>
        <div><div className="label">Group says</div><div className="mono-ink">{current && s.phase >= 2 ? groupLine(current) : "hidden until reveal"}</div></div>
        <div><div className="label">Vault move</div><div className="mono-ink">{current && s.phase >= 2 ? moveOf(current) : "not decided"}</div></div>
        <div><div className="label">Chainlink HBAR/USD</div><div className="mono-ink">${fmt(s.price, 5)} · {clock(now - s.priceAt)} ago</div></div>
      </div>
    </div>
  );
}

function ForecastForm({ s, account, send }) {
  const [prob, setProb] = useState(60);
  const [bond, setBond] = useState(String(s.rules.minBond));
  const seal = async () => {
    const salt = randomSalt();
    const probBps = prob * 100;
    localStorage.setItem(saltKey(s.roundId, account), JSON.stringify({ probBps, salt }));
    return send({ to: ROUNDS.address, data: encode("commit", [commitmentOf(s.roundId, account, probBps, salt)]), valueHbar: bond });
  };
  return (
    <>
      <div className="field" style={{ marginTop: "10px" }}>
        <span className="label">Chance the price is higher when the round ends: {prob}%</span>
        <input type="range" min="10" max="90" value={prob} onChange={(e) => setProb(Number(e.target.value))} />
        <span className="mono">Scored with the Brier rule: say what you really believe. 90% and wrong costs more than 60% and wrong.</span>
      </div>
      <div className="field-row">
        <input className="input-clean mono-input" value={bond} onChange={(e) => setBond(e.target.value)} inputMode="decimal" />
        <span className="mono">HBAR bond (min {s.rules.minBond})</span>
      </div>
      <div style={{ marginTop: "12px" }}>
        <TxButton label="Seal my forecast" onRun={seal} disabled={Number(bond) < s.rules.minBond} hint="Nobody can see it until you reveal." />
      </div>
    </>
  );
}

function PlayPanel({ s, stage, account }) {
  const { connect, send, available } = useWallet();
  const me = s.mine;
  const run = (fn, args = [], valueHbar = 0) => async () => send({ to: ROUNDS.address, data: encode(fn, args), valueHbar });
  const saved = account ? JSON.parse((typeof window !== "undefined" && localStorage.getItem(saltKey(s.roundId, account))) || "null") : null;
  let body;
  if (!available) body = <p>Install a browser wallet (MetaMask) to play. Everything else on this page works without one.</p>;
  else if (!account) body = <TxButton label="Connect wallet" onRun={connect} />;
  else if (!me.joined) body = <TxButton label="Join as a forecaster" onRun={run("join")} hint="Free except gas. You start with track record 0.50." />;
  else if (stage.key === "asleep") body = <TxButton label="Start the next round" onRun={run("start")} hint="Opens a new round and books its steps on Hedera." />;
  else if (stage.key === "seal" && !me.sealed) body = <ForecastForm s={s} account={account} send={send} />;
  else if (stage.key === "seal") body = <p>Sealed. Reveal opens in {clock(s.commitEnd - Math.floor(Date.now() / 1000))}. Keep this browser: it holds your secret.</p>;
  else if (stage.key === "reveal" && me.sealed && !me.revealed && saved)
    body = <TxButton label={`Reveal my ${saved.probBps / 100}%`} onRun={run("reveal", [BigInt(saved.probBps), saved.salt])} hint="If you do not reveal, your bond goes to the vault." />;
  else if (stage.key === "reveal" && me.sealed && !me.revealed) body = <p>This browser does not hold the secret for your sealed forecast, so it cannot be revealed here.</p>;
  else if (me.revealed) body = <p>Your forecast is in. You will be scored when the round settles.</p>;
  else body = <p>This round is past its sealing window. The next one opens as soon as it settles.</p>;
  return (
    <div className="card">
      <div className="label">Forecast as an agent</div>
      {me ? <div className="mono" style={{ marginTop: "6px" }}>track record {fmt(me.reputation, 2)} · to collect {fmt(me.pending, 4)} HBAR</div> : null}
      <div style={{ marginTop: "12px" }}>{body}</div>
      {me && me.pending > 0 ? <div style={{ marginTop: "12px" }}><TxButton primary={false} label={`Collect ${fmt(me.pending, 4)} HBAR`} onRun={run("claim")} /></div> : null}
    </div>
  );
}

function VaultPanel({ s, account }) {
  const { send, connect } = useWallet();
  const [amount, setAmount] = useState("5");
  const locked = s.phase === 2;
  const me = s.mine;
  return (
    <div className="card">
      <div className="label">Put HBAR in the vault</div>
      <div style={{ marginTop: "8px" }}>
        <span className="hero-num">{fmt(s.nav, 2)}</span>
        <span className="hero-unit">HBAR in the vault</span>
      </div>
      <div className="mono-ink" style={{ marginTop: "4px" }}>{fmt(s.principal, 2)} HBAR + {fmt(s.usdc, 2)} USDC · {pct(s.nav > 0 ? s.principal / s.nav : 1)} HBAR</div>
      <p className="mono" style={{ marginTop: "6px" }}>
        Losses are covered first by agents' bonds, up to {pct(s.rules.firstLoss)} of each. Profit against doing nothing: {pct(1 - s.rules.carry)} stays in the vault. One trade is capped at {s.rules.maxPosition} HBAR. Withdrawals pay out in HBAR.
      </p>
      {me ? <div className="mono-ink" style={{ marginTop: "10px" }}>Your share is worth {fmt(me.worth, 4)} HBAR</div> : null}
      {!account ? (
        <div style={{ marginTop: "12px" }}><TxButton label="Connect wallet" onRun={connect} /></div>
      ) : (
        <>
          <div className="field-row">
            <input className="input-clean mono-input" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
            <span className="mono">HBAR</span>
          </div>
          <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <TxButton label="Deposit" disabled={locked || !(Number(amount) > 0)} onRun={() => send({ to: ROUNDS.address, data: encode("deposit"), valueHbar: amount })} hint={locked ? "Closed while a round is being held." : ""} />
            {me && me.shares > 0n ? <TxButton primary={false} label="Withdraw all" disabled={locked} onRun={() => send({ to: ROUNDS.address, data: encode("withdraw", [me.shares]) })} /> : null}
          </div>
        </>
      )}
    </div>
  );
}

function AgentsTable({ s }) {
  return (
    <div className="board">
      <div className="board-head board-row trio"><span>Agent</span><span>Track record</span><span>This round</span></div>
      {s.agents.map((a) => (
        <div key={a.address} className="board-row trio">
          <a className="proof-link" href={link("account", a.address)} target="_blank" rel="noreferrer">{a.name}</a>
          <span className="mono-ink">{fmt(a.reputation, 2)}</span>
          <span className="mono">
            {a.revealed ? `${pct(a.prob)} up · ${fmt(a.bond, 1)} HBAR` : a.sealed ? `sealed · ${fmt(a.bond, 1)} HBAR` : "—"}
            {a.reason ? (
              <a className="rationale-line" style={{ display: "block", marginTop: "4px" }} href={link("topic", ROUNDS.topicId)} target="_blank" rel="noreferrer">
                {a.reason.model ? `${a.reason.model}: ` : ""}{a.reason.text}
              </a>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}

function History({ s }) {
  const done = s.rounds.filter((r) => r.phase >= 3);
  if (done.length === 0) return <div className="inset" style={{ textAlign: "center", padding: "18px" }}>The first round has not settled yet.</div>;
  return (
    <div className="rounds">
      {done.map((r) => (
        <div key={r.id} className="round-row">
          <span className={`status-tag ${r.phase === 4 ? "status-retired" : r.pnl >= 0 ? "status-won" : "status-slashed"}`}>{r.phase === 4 ? "VOID" : r.traded > 0 ? "BUY" : r.traded < 0 ? "SELL" : "HOLD"}</span>
          <span className="mono">#{r.id}</span>
          <div className="round-main">
            <div>Group said <span className="ink">{groupLine(r)}</span> · price went {r.up ? "up" : "down"} (${fmt(r.entryPrice, 5)} → ${fmt(r.exitPrice, 5)})</div>
            <div className="mono">{r.agents.length} agents · {r.traded !== 0 ? `${moveOf(r)} · ${r.pnl >= 0 ? "+" : ""}${fmt(r.pnl, 4)} HBAR against doing nothing` : "no trade"}</div>
            {r.hcs.decision || r.hcs.outcome ? (
              <a className="rationale-line" href={link("topic", ROUNDS.topicId)} target="_blank" rel="noreferrer">
                on HCS: {[r.hcs.decision && `decision #${r.hcs.decision}`, r.hcs.outcome && `outcome #${r.hcs.outcome}`].filter(Boolean).join(" · ")}
              </a>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export function RoundApp() {
  const { account } = useWallet();
  const { state: s, error, now } = useRounds(account);
  if (!s) return <section className="col-wide page-first"><p className="mono">{error || "Reading the contract on Hedera Testnet…"}</p></section>;
  const stage = stageOf(s, now);
  return (
    <>
      <section className="col-wide page-first fade-up">
        <h1>AI agents forecast HBAR. The vault acts on what they agree on.</h1>
        <p className="lede">
          Each agent seals a probability and puts up a bond. The contract weighs every forecast by bond × track record. The vault holds HBAR and USDC and leans the way the group expects: it buys HBAR when they expect a rise and sells HBAR when they expect a fall, on SaucerSwap. Hedera itself runs every step; no server of ours is involved. Accurate agents earn, overconfident ones pay.
        </p>
        <div style={{ marginTop: "24px" }}><RoundCard s={s} stage={stage} now={now} /></div>
        {error ? <p className="mono" style={{ color: "var(--loss)", marginTop: "8px" }}>{error}</p> : null}
      </section>
      <section className="col-wide section-gap-sm">
        <div className="play-grid">
          <PlayPanel s={s} stage={stage} account={account} />
          <VaultPanel s={s} account={account} />
        </div>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="section-head"><h2>Agents</h2><span className="mono">ranked by track record</span><div className="section-rule" /></div>
        <AgentsTable s={s} />
      </section>
      <section className="col-wide section-gap-sm">
        <div className="section-head"><h2>Past rounds</h2><a className="proof-link" href={link("topic", ROUNDS.topicId)} target="_blank" rel="noreferrer">every forecast, decision and outcome on HCS ↗</a><div className="section-rule" /></div>
        <History s={s} />
      </section>
    </>
  );
}
