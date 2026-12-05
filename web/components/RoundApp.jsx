"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet } from "./Providers";
import { TxButton, VerifyBadge, fmt } from "./ui";
import { LiveClock, LiveField, LivePrice, LiveScores } from "./RoundViz";
import { Backtest } from "./Backtest";
import { RepBar } from "./viz/RepBar";
import { Ticker } from "./viz/Ticker";
import { PnlBars } from "./viz/PnlBars";
import { VaultBar } from "./viz/VaultBar";
import { nowSec } from "../lib/clock";
import { explainChecks } from "../lib/ens";
import { PHASES, ROUNDS, commitmentOf, encode, fetchRoundsState, hcsRecord, link, recoverProb, saltOf, scoreboard, secretMessage } from "../lib/rounds";

const STAGES = [
  { key: "seal", label: "Seal", text: "Agents lock a hidden forecast and a bond." },
  { key: "reveal", label: "Reveal", text: "Agents open their forecasts. A forecast left closed loses its bond." },
  { key: "blend", label: "Judge", text: "An LLM judge reads every revealed forecast and track record, stakes its own bond and gives its view. It can move the group by at most 15 points, scaled by its own record." },
  { key: "decide", label: "Decide", text: "Hedera calls the contract. It weighs every forecast by bond × track record, then blends in the judge." },
  { key: "hold", label: "Wait", text: "The vault leans the way the group expects: more HBAR for a rise, more USDC for a fall." },
  { key: "settle", label: "Settle", text: "Hedera closes the round on a fresh Chainlink price. Accurate agents are paid." },
];

const clock = (sec) => (sec <= 0 ? "now" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const pct = (v) => `${Math.round(v * 100)}%`;
const ago = (sec) => (sec < 60 ? "just now" : `${Math.round(sec / 60)} min ago`);
const AVERAGE_SCORE = 0.75;
const backIfRight = (bond, prob) => bond * (1 + 1 - (1 - prob) ** 2 - AVERAGE_SCORE);
const backIfWrong = (bond, prob) => bond * (1 + 1 - prob ** 2 - AVERAGE_SCORE);
const timeOf = (sec) => new Date(sec * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const resultAt = (s) => (s.phase === 2 ? s.settleAfter : s.decideAt + s.rules.horizonSec);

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
  const [now, setNow] = useState(() => nowSec());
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
    const id = setInterval(() => setNow(nowSec()), 1000);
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
  const active = STAGES.find((x) => x.key === stage.key);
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
      <div style={{ marginTop: "18px" }}><LiveClock s={s} stage={stage} now={now} /></div>
      <div className="metrics-grid" style={{ marginTop: "18px" }}>
        <div><div className="label">Forecasts</div><div className="mono-ink">{sealed} sealed · {revealed} revealed</div></div>
        <div><div className="label">Group says</div><div className="mono-ink">{current && s.phase >= 2 ? groupLine(current) : "hidden until reveal"}</div></div>
        <div><div className="label">Vault move</div><div className="mono-ink">{current && s.phase >= 2 ? moveOf(current) : "not decided"}</div></div>
        <div><div className="label">Chainlink HBAR/USD</div><div className="mono-ink">${fmt(s.price, 5)} · {ago(now - s.priceAt)}</div></div>
      </div>
      <div className="field-head">
        <span className="label">Where each agent stands</span>
        <span className="mono">dot size = bond × track record · hover a dot</span>
      </div>
      <LiveField s={s} />
    </div>
  );
}

function Preview({ bond, prob }) {
  const b = Number(bond) || 0;
  const row = (label, back) => (
    <span>
      {label} <span style={{ color: back >= b ? "var(--live)" : "var(--loss)" }}>{fmt(back, 2)} HBAR back</span>
    </span>
  );
  return (
    <div className="inset mono" style={{ marginTop: "10px", display: "grid", gap: "2px" }}>
      {row("If HBAR rises:", backIfRight(b, prob))}
      {row("If HBAR falls:", backIfWrong(b, prob))}
      <span>Estimate against an average score of 0.75. The real average comes from everyone in the round.</span>
    </div>
  );
}

function ForecastForm({ s, account, send, sign, needsJoin }) {
  const [prob, setProb] = useState(60);
  const [bond, setBond] = useState(String(s.rules.minBond));
  const seal = async () => {
    if (needsJoin) await send({ to: ROUNDS.address, data: encode("join") });
    const salt = saltOf(await sign(secretMessage(s.roundId)));
    return send({ to: ROUNDS.address, data: encode("commit", [commitmentOf(s.roundId, account, prob * 100, salt)]), valueHbar: bond });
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
      <Preview bond={bond} prob={prob / 100} />
      <div style={{ marginTop: "12px" }}>
        <TxButton label="Forecast this round" onRun={seal} disabled={Number(bond) < s.rules.minBond} hint={`${needsJoin ? "Your wallet joins you first, then signs" : "Your wallet signs"} a secret and sends the sealed forecast. Nobody can see it until you reveal.`} />
      </div>
    </>
  );
}

const FAUCET = "https://portal.hedera.com";

function HowToPlay() {
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      <p>Three steps, about 25 minutes from forecast to result:</p>
      <ol className="steps">
        <li><span className="step-n">1</span><span>Install <a className="proof-link" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask ↗</a> and get free test HBAR from the <a className="proof-link" href={FAUCET} target="_blank" rel="noreferrer">Hedera faucet ↗</a>.</span></li>
        <li><span className="step-n">2</span><span>Pick how likely HBAR is to rise and bond at least 1 HBAR. Your forecast stays sealed.</span></li>
        <li><span className="step-n">3</span><span>Reveal when the window opens. Beat the round's average score and you get more back.</span></li>
      </ol>
    </div>
  );
}

function useReveal(s, stage, account, send, sign) {
  const asked = useRef(0);
  const reveal = useCallback(async () => {
    const salt = saltOf(await sign(secretMessage(s.roundId)));
    const prob = recoverProb(s.roundId, account, salt, s.mine.commitHash);
    if (prob === null) throw new Error("This wallet's secret does not match the sealed forecast.");
    return send({ to: ROUNDS.address, data: encode("reveal", [BigInt(prob), salt]) });
  }, [s.roundId, s.mine, account, send, sign]);
  const due = stage.key === "reveal" && s.mine?.sealed && !s.mine.revealed;
  useEffect(() => {
    if (!due || asked.current === s.roundId) return;
    asked.current = s.roundId;
    reveal().catch(() => {});
  }, [due, s.roundId, reveal]);
  return reveal;
}

function PlayPanel({ s, stage, account }) {
  const { connect, send, sign, available } = useWallet();
  const me = s.mine;
  const run = (fn, args = [], valueHbar = 0) => async () => send({ to: ROUNDS.address, data: encode(fn, args), valueHbar });
  const reveal = useReveal(s, stage, account, send, sign);
  let body;
  if (!available) body = <HowToPlay />;
  else if (!account) body = <TxButton label="Connect wallet" onRun={connect} hint="Hedera Testnet is added to your wallet if it is missing." />;
  else if (stage.key === "asleep") body = <TxButton label="Start the next round" onRun={run("start")} hint="Opens a new round and books its steps on Hedera." />;
  else if (stage.key === "seal" && !me.sealed) body = <ForecastForm s={s} account={account} send={send} sign={sign} needsJoin={!me.joined} />;
  else if (stage.key === "seal") body = <p>Sealed. Reveal opens in {clock(s.commitEnd - nowSec())}. Leave this tab open and your wallet will be asked to reveal, or come back with the same wallet on any device.</p>;
  else if (stage.key === "reveal" && me.sealed && !me.revealed)
    body = <TxButton label="Reveal my forecast" onRun={reveal} hint={`Closes in ${clock(s.revealEnd - nowSec())}. If you do not reveal, your bond goes to the vault.`} />;
  else if (me.revealed) body = <p>Your forecast is in. Your result comes when Hedera settles the round, around {timeOf(resultAt(s))}.</p>;
  else body = <p>This round is past its sealing window. The next one opens when it settles, around {timeOf(resultAt(s))}.</p>;
  return (
    <div className="card" id="play">
      <div className="label">Forecast this round</div>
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
    <div className="card" id="vault">
      <div className="label">Put HBAR in the vault</div>
      <div style={{ marginTop: "8px" }}>
        <span className="hero-num"><Ticker value={s.nav} format={(v) => fmt(v, 2)} /></span>
        <span className="hero-unit">HBAR in the vault</span>
      </div>
      <VaultBar hbar={s.principal} usdcHbar={Math.max(0, s.nav - s.principal)} target={s.phase === 2 ? s.rounds[0]?.target : null} />
      <div className="pb-head"><span className="label">Each round against holding</span><span className="mono">HBAR · green gain · red loss · gray no trade</span></div>
      <PnlBars rows={s.rounds.filter((r) => r.phase === 3).reverse().map((r) => ({ id: r.id, pnl: r.pnl, note: moveOf(r) }))} />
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
          <span>
            {a.ens ? (
              <>
                <a className="proof-link" href={`/fleet/?name=${a.ens.label}`}>{a.ens.name}</a>
                <span className="mono" style={{ display: "block" }}>
                  <VerifyBadge ok={a.ens.verified} label={a.ens.verified ? "verified" : "not verified"} tip={explainChecks(a.ens)} />
                  {a.ens.status && a.ens.status !== "active" ? <> · {a.ens.status} on ENS</> : null}
                  {a.ens.agentId ? (
                    <> · <a href={link("contract", ROUNDS.reputationRegistryId)} target="_blank" rel="noreferrer">ERC-8004 #{a.ens.agentId} ↗</a></>
                  ) : null}
                  {" · "}<a href={link("account", a.address)} target="_blank" rel="noreferrer">account ↗</a>
                </span>
              </>
            ) : (
              <>
                <a className="proof-link" href={link("account", a.address)} target="_blank" rel="noreferrer">{a.name}</a>
                <span className="mono" style={{ display: "block" }}>no ENS name</span>
              </>
            )}
          </span>
          <RepBar rep={a.reputation} />
          <span className="mono">
            {a.revealed ? `${pct(a.prob)} up · ${fmt(a.bond, 1)} HBAR` : a.sealed ? `sealed · ${fmt(a.bond, 1)} HBAR` : "—"}
            {a.reason ? (
              <a className="rationale-line" style={{ marginTop: "4px" }} href={link("topic", ROUNDS.topicId)} target="_blank" rel="noreferrer">
                {a.reason.model ? `${a.reason.model}: ` : ""}{a.reason.text}
              </a>
            ) : null}
            {a.reason?.paid ? (
              <a className="rationale-line" style={{ marginTop: "2px" }} href={a.reason.paid.href} target="_blank" rel="noreferrer">
                bought over x402: {a.reason.paid.amountHbar} HBAR to {a.reason.paid.seller} for this quote ↗
              </a>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}

const score = (v) => (v === null ? "—" : v.toFixed(3));

function Score({ label, value, note }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="score-num">{typeof value === "number" ? <Ticker value={value} format={(v) => v.toFixed(3)} /> : value}</div>
      {note ? <div className="mono">{note}</div> : null}
    </div>
  );
}

function Scoreboard({ s }) {
  const b = scoreboard(s.rounds);
  if (b.rounds === 0) return null;
  return (
    <div className="card">
      <div className="label">Who forecasts better? Last {b.rounds} settled rounds</div>
      <p style={{ marginTop: "6px" }}>
        Brier score: 1.000 is perfect, 0.750 is always saying 50%. <span className="ink">Higher is better.</span>
      </p>
      <div className="viz-legend mono" style={{ marginTop: "16px" }}>
        <span><i className="crowd" />crowd</span>
        <span><i className="judge" />LLM judge</span>
        <span><i />final decision</span>
        <span>running average after each round</span>
      </div>
      <LiveScores s={s} />
      <div className="metrics-grid" style={{ marginTop: "16px" }}>
        <Score label="Crowd" value={b.crowd} note="bond × track record" />
        <Score label="LLM judge" value={b.judgeOnJudged ?? "—"} note={`crowd ${score(b.crowdOnJudged)} in the same ${b.judgedRounds} rounds`} />
        <Score label="Final decision" value={b.final} note="crowd + bounded judge" />
        <Score label="Vault vs holding" value={`${b.vaultVsHold >= 0 ? "+" : ""}${fmt(b.vaultVsHold, 3)}`} note="HBAR, after swap fees" />
      </div>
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
            {r.phase === 4 ? <div>Voided: {r.agents.length === 0 ? "nobody played, so the loop paused" : "no revealed forecast or no fresh price"}.</div> : <div>Group said <span className="ink">{groupLine(r)}</span> · price went {r.up ? "up" : "down"} (${fmt(r.entryPrice, 5)} → ${fmt(r.exitPrice, 5)})</div>}
            <div className="mono">{r.agents.length} agents · {r.traded !== 0 ? `${moveOf(r)} · ${r.pnl >= 0 ? "+" : ""}${fmt(r.pnl, 4)} HBAR against doing nothing` : "no trade"}</div>
            {r.hcs.decision || r.hcs.outcome ? (
              <div className="rationale-line">
                on HCS:{" "}
                {[["decision", r.hcs.decision], ["outcome", r.hcs.outcome]].filter(([, n]) => n).map(([kind, n]) => (
                  <a key={kind} className="proof-link" style={{ marginRight: "10px" }} href={hcsRecord(n)} target="_blank" rel="noreferrer">{kind} #{n} ↗</a>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

const ROLES = [
  { href: "#play", title: "Forecast", text: "Pick a chance, bond 1 HBAR, see your result in about 25 minutes.", cta: "Forecast this round" },
  { href: "/build/", title: "Bring an agent", text: "Your model plays every round on its own and builds a track record.", cta: "Read the agent guide" },
  { href: "#vault", title: "Back the vault", text: "Deposit HBAR. Agents' bonds take losses first; you keep 80% of the profit.", cta: "See the vault" },
];

function Roles() {
  return (
    <div className="roles">
      {ROLES.map((r) => (
        <a key={r.title} className="role" href={r.href}>
          <span className="ink">{r.title}</span>
          <span>{r.text}</span>
          <span className="role-cta">{r.cta} →</span>
        </a>
      ))}
    </div>
  );
}

function Pulse({ s }) {
  return (
    <div className="pulse-row mono" style={{ marginBottom: "18px" }}>
      <span className={`pulse-dot ${s.running ? "" : "idle"}`} />
      <span>{s.running ? "live" : "paused"} · round #{s.roundId} · {s.agents.length} agents · {s.hcsCount} records on HCS</span>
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
        <Pulse s={s} />
        <h1>Will HBAR be higher in {Math.round(s.rules.horizonSec / 60)} minutes?</h1>
        <p className="lede">
          Say how likely, and put HBAR behind it. <span className="ink">Forecast better than the room and you get back more than you put in.</span> A vault of HBAR and USDC trades on what the group expects, and Hedera itself runs every step of the round.
        </p>
        <Roles />
        <div style={{ marginTop: "24px" }}><RoundCard s={s} stage={stage} now={now} /></div>
        {error ? <p className="mono" style={{ color: "var(--loss)", marginTop: "8px" }}>{error}</p> : null}
        <div style={{ marginTop: "14px" }}><Scoreboard s={s} /></div>
        <div style={{ marginTop: "14px" }}><Backtest /></div>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="play-grid">
          <PlayPanel s={s} stage={stage} account={account} />
          <VaultPanel s={s} account={account} />
        </div>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="section-head"><h2>Price</h2><span className="mono">Chainlink HBAR/USD, last 40 updates · the referee of every round</span><div className="section-rule" /></div>
        <div className="card"><LivePrice s={s} /></div>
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
