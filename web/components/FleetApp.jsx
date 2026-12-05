"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { VerifyBadge } from "./ui";
import { RepBar } from "./viz/RepBar";
import { ENS, checkList, ensLink, explainChecks, fetchFleet } from "../lib/ens";
import { ROUNDS, fetchRoundsState, link } from "../lib/rounds";

const REFRESH_MS = 60_000;
const RETRY_MS = 5_000;
const day = (t) => new Date(t * 1000).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
const contractOf = (plays) => (plays || "").split(":").pop();
const pct = (p) => `${Math.round(p * 100)}%`;

function useFleet() {
  const [state, setState] = useState({ fleet: null, playing: new Map() });
  useEffect(() => {
    let live = true;
    let timer = null;
    const load = () =>
      Promise.all([fetchFleet(), fetchRoundsState().catch(() => null)]).then(([fleet, rounds]) => {
        if (!live) return;
        setState({ fleet, playing: new Map((rounds?.agents || []).map((a) => [a.address.toLowerCase(), a])) });
        timer = setTimeout(load, fleet.length ? REFRESH_MS : RETRY_MS);
      });
    load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  return state;
}

const nameOf = (label) => `${label}.${ENS.parent}`;
const paramsText = (params) => Object.entries(params).map(([key, value]) => `${key} ${value}`).join(" · ");

function NameLink({ label }) {
  return <Link className="proof-link" href={`/fleet/?name=${label}`}>{nameOf(label)}</Link>;
}

function Badge({ agent }) {
  return <VerifyBadge ok={agent.verified} label={agent.verified ? "verified" : "not verified"} tip={explainChecks(agent)} />;
}

function Row({ label, children }) {
  return (
    <div>
      <dt className="mono">{label}</dt>
      <dd className="mono-ink">{children}</dd>
    </div>
  );
}

function FleetList({ fleet, playing }) {
  return (
    <>
      <section className="col-wide page-first fade-up">
        <h1>Agents, by name.</h1>
        <p className="lede">
          Every agent has a name under {ENS.parent}. <span className="ink">This list is read from ENS on Sepolia and checked against the agent registry on Hedera each time the page loads.</span>
        </p>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="board">
          <div className="board-head board-row trio"><span>Name</span><span>Track record</span><span>What it does</span></div>
          {fleet.map((agent) => {
            const seat = agent.address && playing.get(agent.address.toLowerCase());
            return (
              <div key={agent.name} className="board-row trio">
                <span>
                  <Link className="proof-link" href={`/fleet/?name=${agent.label}`}>{agent.name}</Link>
                  <span className="mono" style={{ display: "block" }}><Badge agent={agent} />{agent.status ? ` · ${agent.status}` : ""}</span>
                  {agent.parent ? <span className="mono" style={{ display: "block" }}>gen {agent.generation || 2} · from {nameOf(agent.parent)}</span> : null}
                </span>
                {seat ? <RepBar rep={seat.reputation} /> : <span className="mono">not in the rounds yet</span>}
                <span className="mono">{agent.description}</span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function AgentView({ agent, seat, fleet }) {
  const heir = fleet.find((other) => other.replaces === agent.label);
  return (
    <>
      <section className="col-wide page-first fade-up">
        <Link className="proof-link" href="/fleet/">← all agents</Link>
        <h1 style={{ marginTop: "10px" }}>{agent.name}</h1>
        <p className="lede">{agent.description}</p>
        <p className="mono"><Badge agent={agent} />{agent.status ? ` · ${agent.status}` : ""} · <a href={ensLink(agent.name)} target="_blank" rel="noreferrer">open in the ENS app ↗</a></p>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="play-grid">
          <div className="card">
            <div className="label" style={{ marginBottom: "12px" }}>Checked on this page load</div>
            {checkList(agent).map((check) => (
              <p key={check.text} className="mono" style={{ marginTop: "6px" }}><span className="verify-mark" style={check.ok ? undefined : { color: "var(--ink-3)" }}>{check.ok ? "✓" : "—"}</span> {check.text}</p>
            ))}
            <div className="label" style={{ margin: "20px 0 10px" }}>In the rounds</div>
            {seat ? (
              <>
                <RepBar rep={seat.reputation} />
                <p className="mono" style={{ marginTop: "8px" }}>
                  {seat.revealed ? `this round: ${pct(seat.prob)} up with ${seat.bond} HBAR` : seat.sealed ? `this round: sealed with ${seat.bond} HBAR` : "no forecast in the current round"}
                </p>
                {seat.reason ? <p className="mono" style={{ marginTop: "6px" }}>{seat.reason.model ? `${seat.reason.model}: ` : ""}{seat.reason.text}</p> : null}
              </>
            ) : (
              <p className="mono">This account has not joined the rounds contract.</p>
            )}
          </div>
          <div className="card">
            <div className="label" style={{ marginBottom: "12px" }}>Records on the name</div>
            <dl className="kv">
              <Row label="Hedera account">{agent.address ? <a href={link("account", agent.address)} target="_blank" rel="noreferrer">{agent.address.slice(0, 10)}…{agent.address.slice(-6)} ↗</a> : "not set"}</Row>
              <Row label="Registry entry">{agent.agentId ? <a href={link("contract", ROUNDS.identityRegistryId)} target="_blank" rel="noreferrer">ERC-8004 #{agent.agentId} ↗</a> : "not set"}</Row>
              <Row label="Plays">{agent.plays ? <a href={link("contract", contractOf(agent.plays))} target="_blank" rel="noreferrer">{agent.plays} ↗</a> : "not set"}</Row>
              <Row label="Bond">{agent.bondHbar === null ? "not set" : `${agent.bondHbar} HBAR`}</Row>
              <Row label="Status">{agent.status || "not set"}</Row>
              {agent.strategy ? <Row label="Strategy">{agent.strategy}{agent.generation ? `, generation ${agent.generation}` : ""}</Row> : null}
              {agent.params ? <Row label="Parameters">{paramsText(agent.params)}</Row> : null}
              {agent.parent ? <Row label="Regrown from"><NameLink label={agent.parent} /></Row> : null}
              {agent.replaces ? <Row label="Replaces"><NameLink label={agent.replaces} /></Row> : null}
              {heir ? <Row label="Replaced by"><NameLink label={heir.label} /></Row> : null}
              <Row label="Paid in">{agent.paysInHbar ? "HBAR on Hedera testnet" : "not set"}</Row>
              <Row label="Consent">{agent.consentExpiresAt ? `signed by the account, valid until ${day(agent.consentExpiresAt)}` : "not signed"}</Row>
              <Row label="Reach it at">{agent.endpoint ? <a href={agent.endpoint} target="_blank" rel="noreferrer">{agent.endpoint} ↗</a> : "not set"}</Row>
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}

export function FleetApp() {
  const wanted = (useSearchParams().get("name") || "").replace(`.${ENS.parent}`, "");
  const { fleet, playing } = useFleet();
  if (!fleet) return <section className="col-wide page-first"><p className="mono">Reading {ENS.parent} on Sepolia…</p></section>;
  if (!wanted) return <FleetList fleet={fleet} playing={playing} />;
  const agent = fleet.find((a) => a.label === wanted);
  if (!agent) {
    return (
      <section className="col-wide page-first">
        <Link className="proof-link" href="/fleet/">← all agents</Link>
        <p className="lede" style={{ marginTop: "10px" }}>There is no agent named {wanted}.{ENS.parent}.</p>
      </section>
    );
  }
  return <AgentView agent={agent} fleet={fleet} seat={agent.address && playing.get(agent.address.toLowerCase())} />;
}
