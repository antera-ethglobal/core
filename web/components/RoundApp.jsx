"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet } from "./Providers";
import { PageHead } from "./Shell";
import { TxButton, fmt } from "./ui";
import { LivePrice } from "./RoundViz";
import { useRounds } from "./app/useRounds";
import { ago, clock, moveOf, pct, resultAt, signed, tenth, timeOf } from "./app/format";
import { nowSec } from "../lib/clock";
import { payouts } from "../lib/rules";
import { PHASES, ROUNDS, commitmentOf, encode, hcsRecord, link, recoverProb, saltOf, secretMessage } from "../lib/rounds";

const STAGES = [
  { key: "seal", label: "Seal", text: "Agents lock a hidden forecast and a bond." },
  { key: "reveal", label: "Reveal", text: "Agents open their forecasts. A forecast left closed loses its bond." },
  { key: "blend", label: "Judge", text: "An LLM judge reads every revealed forecast and track record, stakes its own bond and gives its view. It can move the group by at most 15 points, scaled by its own record." },
  { key: "decide", label: "Decide", text: "Hedera calls the contract. It weighs every forecast by bond × track record, then blends in the judge." },
  { key: "hold", label: "Wait", text: "The vault leans the way the group expects: more HBAR for a rise, more USDC for a fall." },
  { key: "settle", label: "Settle", text: "Hedera closes the round on a fresh Chainlink price. Accurate agents are paid." },
];

const AVERAGE_SCORE = 0.75;
const backIfRight = (bond, prob) => bond * (1 + 1 - (1 - prob) ** 2 - AVERAGE_SCORE);
const backIfWrong = (bond, prob) => bond * (1 + 1 - prob ** 2 - AVERAGE_SCORE);

function viewOf(r, threshold) {
  if (r.consensus >= threshold) return "rise";
  if (r.consensus <= 1 - threshold) return "fall";
  return "none";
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

function PhaseRail({ s, stage }) {
  const current = s.rounds[0];
  const index = STAGES.findIndex((x) => x.key === stage.key);
  const times = { seal: s.commitEnd, reveal: s.revealEnd, blend: s.decideAt, decide: s.decideAt, hold: resultAt(s), settle: resultAt(s) };
  return (
    <div className="rail-part">
      <div className="rail-head">
        <span className="label">Round #{s.roundId} · {PHASES[s.phase]}</span>
        <a className="proof-link" href={link("contract", ROUNDS.contractId)} target="_blank" rel="noreferrer">contract ↗</a>
      </div>
      <ol className="phases">
        {STAGES.map((x, k) => (
          <li key={x.key} className={index < 0 ? "" : k < index ? "done" : k === index ? "now" : ""}>
            <span>{x.label}</span>
            <span className="mono">{times[x.key] ? `${x.key === "decide" || x.key === "settle" ? "at" : "until"} ${timeOf(times[x.key])}` : ""}</span>
          </li>
        ))}
      </ol>
      <p className="mono">{explain(stage.key, STAGES[index], current, s)}</p>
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

const isJudge = (a) => a.name === "judge";
const forecastersOf = (agents) => agents.filter((a) => a.sealed && !isJudge(a));

const crowdNow = (agents) => {
  const shown = forecastersOf(agents).filter((a) => a.revealed);
  const weight = shown.reduce((sum, a) => sum + a.bond * a.reputation, 0);
  return weight ? shown.reduce((sum, a) => sum + a.bond * a.reputation * a.prob, 0) / weight : null;
};

function Summary({ s }) {
  const done = s.rounds.filter((r) => r.phase === 3 && r.blend);
  const right = done.filter((r) => (r.blend.crowd > 0.5) === r.up).length;
  const pnl = done.reduce((sum, r) => sum + r.pnl, 0);
  return (
    <p className="summary">
      <span><b>{done.length}</b> recent rounds settled</span>
      <span>·</span>
      <span>crowd right <b>{done.length ? pct(right / done.length) : "—"}</b></span>
      <span>·</span>
      <span>vault <b className={pnl >= 0 ? "up" : "down"}>{signed(pnl)} HBAR</b> vs holding</span>
      <span>·</span>
      <a className="proof-link" href={link("topic", ROUNDS.topicId)} target="_blank" rel="noreferrer">{s.hcsCount} records on HCS ↗</a>
    </p>
  );
}

function Figures({ s, stage, now }) {
  const r = s.rounds[0];
  const decided = r && s.phase >= 2;
  const sealed = forecastersOf(s.agents);
  const revealed = sealed.filter((a) => a.revealed);
  const crowd = crowdNow(s.agents);
  const vs = decided && r.entryPrice ? s.price / r.entryPrice - 1 : 0;
  const tone = vs > 0 ? "up" : vs < 0 ? "down" : "";
  const time = stage.until
    ? { label: "Next step in", value: clock(stage.until - now) }
    : { label: "Status", value: stage.key === "asleep" ? "Asleep" : "Hedera", unit: stage.key === "asleep" ? "" : "calling" };
  const cells = decided
    ? [
        { label: "Final decision", value: tenth(r.consensus), unit: "higher" },
        { label: "Vault target", value: pct(r.target), unit: "HBAR" },
        { label: "Price vs entry", value: `${signed(vs * 100, 2)}%`, tone },
        time,
      ]
    : [
        { label: "Forecasts", value: stage.key === "seal" ? sealed.length : `${revealed.length} of ${sealed.length}`, unit: stage.key === "seal" ? "sealed" : "revealed" },
        { label: "Crowd so far", value: crowd === null ? "Hidden" : tenth(crowd), unit: crowd === null ? "" : "higher" },
        { label: "HBAR/USD", value: `$${fmt(s.price, 5)}`, unit: ago(now - s.priceAt) },
        time,
      ];
  return (
    <div className="figures">
      {cells.map((c) => (
        <div key={c.label}>
          <div className="figure-label">{c.label}</div>
          <span className={`figure ${c.tone || ""}`}>{c.value}</span> <span className="figure-unit">{c.unit}</span>
        </div>
      ))}
    </div>
  );
}

function Lean({ p, strong }) {
  return (
    <span className="lean">
      <span className={strong ? "lean-value strong" : "lean-value"}>{tenth(p)}</span>
      <span className="lean-track">
        <span className="lean-mid" />
        <span className="lean-dot" style={{ left: `${p * 100}%` }} />
      </span>
    </span>
  );
}

function AgentRows({ s }) {
  const r = s.rounds[0];
  const decided = r && s.phase >= 2;
  const entrants = forecastersOf(s.agents);
  const revealed = entrants.filter((a) => a.revealed);
  const crowd = decided && r.blend ? r.blend.crowd : crowdNow(s.agents);
  const lean = decided ? r.consensus : crowd;
  const up = decided && r.entryPrice && s.price !== r.entryPrice ? s.price > r.entryPrice : (lean ?? 0.5) > 0.5;
  const projected = new Map(
    revealed.length ? payouts(revealed.map((a) => ({ address: a.address, bond: a.bond, prob: a.prob, rep: a.reputation })), up, 0).map((e) => [e.address, e.paid - e.bond]) : [],
  );
  return (
    <section>
      <div className="block-head">
        <h2>Agents</h2>
        <span>{revealed.length} of {entrants.length} revealed</span>
      </div>
      <div className="table-card">
        <table className="table">
          <thead>
            <tr>
              <th>Agent</th>
              <th className="num">Bond</th>
              <th>Forecast</th>
              <th className="num">If it ends {up ? "higher" : "lower"}</th>
            </tr>
          </thead>
          <tbody>
            {entrants.length === 0 ? (
              <tr><td colSpan={4} className="soft">No forecast sealed in this round yet.</td></tr>
            ) : null}
            {entrants.map((a) => (
              <tr key={a.address}>
                <td>
                  <a href={a.ens ? `/fleet/?name=${a.ens.label}` : link("account", a.address)}>{a.name}</a>
                  {a.reason?.paid ? (
                    <a className="paid" href={a.reason.paid.href} target="_blank" rel="noreferrer">paid {a.reason.paid.amountHbar} HBAR for data ↗</a>
                  ) : null}
                </td>
                <td className="num">{fmt(a.bond, 1)}</td>
                <td title={a.reason?.text || ""}>{a.revealed ? <Lean p={a.prob} /> : <span className="soft">Sealed</span>}</td>
                <td className={`num ${!projected.has(a.address) ? "soft" : projected.get(a.address) >= 0 ? "up" : "down"}`}>
                  {projected.has(a.address) ? signed(projected.get(a.address)) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Crowd</th>
              <td className="num soft">{fmt(revealed.reduce((sum, a) => sum + a.bond, 0), 1)}</td>
              <td>{crowd === null ? <span className="soft">Hidden until reveal</span> : <Lean p={crowd} />}</td>
              <td />
            </tr>
            <tr className="final">
              <th>Final decision</th>
              <td />
              <td>{decided ? <Lean p={r.consensus} strong /> : <span className="soft">At {timeOf(s.decideAt)}</span>}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function Judge({ s }) {
  const r = s.rounds.find((x) => x.note?.text);
  return (
    <section>
      <div className="block-head">
        <h2>The judge{r ? ` · round #${r.id}` : ""}</h2>
        {r?.hcs.decision ? <a className="proof-link" href={hcsRecord(r.hcs.decision)} target="_blank" rel="noreferrer">On HCS ↗</a> : null}
      </div>
      {r ? <blockquote className="quote">{r.note.text}</blockquote> : <p className="soft">Reads the forecasts after the reveal window.</p>}
    </section>
  );
}

function Past({ s }) {
  const done = s.rounds.filter((r) => r.phase >= 3);
  return (
    <section>
      <div className="block-head">
        <h2>Past rounds</h2>
      </div>
      <table className="table plain">
        <thead>
          <tr>
            <th>Round</th>
            <th>Outcome</th>
            <th>Crowd</th>
            <th>Vault</th>
            <th className="num">Vault vs holding</th>
          </tr>
        </thead>
        <tbody>
          {done.map((r) => (
            <tr key={r.id}>
              <td>{r.hcs.outcome ? <a className="proof-link" href={hcsRecord(r.hcs.outcome)} target="_blank" rel="noreferrer">#{r.id} ↗</a> : `#${r.id}`}</td>
              <td>{r.phase === 4 ? "Voided" : r.up ? "↑ Higher" : "↓ Lower"}</td>
              <td className="soft">{r.phase === 4 || !r.blend ? "—" : (r.blend.crowd > 0.5) === r.up ? "Right" : "Wrong"}</td>
              <td className="soft">{r.phase === 4 ? "—" : moveOf(r)}</td>
              <td className={`num ${r.pnl >= 0 ? "up" : "down"}`}>{r.phase === 4 ? "—" : `${signed(r.pnl, 4)} HBAR`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Decided({ s }) {
  const r = s.rounds.find((x) => x.blend && (x.phase === 2 || x.phase === 3));
  if (!r) return null;
  const { crowd, judge } = r.blend;
  const points = (r.consensus - crowd) * 100;
  return (
    <div className="rail-part">
      <h2>How the vault decided · #{r.id}</h2>
      <dl className="decided">
        <div><dt>Crowd</dt><dd>{tenth(crowd)}</dd></div>
        <div><dt>Judge</dt><dd>{judge === null ? "silent" : `${signed(points, 1)} pts`}</dd></div>
        <div><dt>Final decision</dt><dd>{tenth(r.consensus)} → {pct(r.target)} HBAR</dd></div>
      </dl>
    </div>
  );
}

export function RoundApp() {
  const { account } = useWallet();
  const { state: s, error, now } = useRounds(account);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#play") setPlaying(true);
  }, []);
  if (!s) return <><PageHead title="Rounds" /><div className="app-body"><p className="mono">{error || "Reading the contract on Hedera Testnet…"}</p></div></>;
  const stage = stageOf(s, now);
  return (
    <>
      <PageHead title="Rounds" />
      <div className="app-body fade-up">
        <Summary s={s} />
        <div className="split">
          <div className="split-main">
            <section>
              <div className="question-row">
                <div>
                  <div className="figure-label">Round {s.roundId}</div>
                  <h1 className="question">Will HBAR be higher in {Math.round(s.rules.horizonSec / 60)} minutes?</h1>
                </div>
                <button type="button" className="launch" onClick={() => setPlaying((v) => !v)}>{playing ? "Close" : "Forecast this round"}</button>
              </div>
              <Figures s={s} stage={stage} now={now} />
              <div hidden={!playing}>
                <PlayPanel s={s} stage={stage} account={account} />
              </div>
              {error ? <p className="mono down">{error}</p> : null}
            </section>
            <AgentRows s={s} />
            <Judge s={s} />
            <Past s={s} />
          </div>
          <aside className="rail">
            <PhaseRail s={s} stage={stage} />
            <div className="rail-part">
              <div className="rail-head"><h2>HBAR/USD</h2><span className="mono">${fmt(s.price, 5)}</span></div>
              <LivePrice s={s} />
            </div>
            <Decided s={s} />
          </aside>
        </div>
      </div>
    </>
  );
}
