"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHead } from "./Shell";
import { VerifyBadge } from "./ui";
import { RepBar } from "./viz/RepBar";
import { ENS, checkList, ensLink, explainChecks, fetchFleet, isService } from "../lib/ens";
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

const priceText = (entry) => (entry.priceHbar === null ? "price not set" : `${entry.priceHbar} HBAR a call`);
const accountLink = (address) => <a href={link("account", address)} target="_blank" rel="noreferrer">{address.slice(0, 10)}…{address.slice(-6)} ↗</a>;

function ServiceList({ services }) {
  if (services.length === 0) return null;
  return (
    <section className="col-wide section-gap-sm">
      <h2>Services the agents pay for.</h2>
      <p className="lede">An agent finds a seller by its name here, and pays only the Hedera account that name points at.</p>
      <div className="board" style={{ marginTop: "16px" }}>
        <div className="board-head board-row trio"><span>Name</span><span>Price</span><span>What it sells</span></div>
        {services.map((service) => (
          <div key={service.name} className="board-row trio">
            <span><Link className="proof-link" href={`/fleet/?name=${service.label}`}>{service.name}</Link></span>
            <span className="mono">{priceText(service)}{service.paysInHbar ? ", paid in HBAR over x402" : ""}</span>
            <span className="mono">{service.description}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ServiceView({ service }) {
  return (
    <>
      <section className="col-wide page-first fade-up">
        <Link className="proof-link" href="/fleet/">← all agents</Link>
        <h1 style={{ marginTop: "10px" }}>{service.name}</h1>
        <p className="lede">{service.description}</p>
        <p className="mono">a service, not a forecaster{service.status ? ` · ${service.status}` : ""} · <a href={ensLink(service.name)} target="_blank" rel="noreferrer">open in the ENS app ↗</a></p>
      </section>
      <section className="col-wide section-gap-sm">
        <div className="card">
          <div className="label" style={{ marginBottom: "12px" }}>Records on the name</div>
          <dl className="kv">
            <Row label="Sells">{service.sells || "not set"}</Row>
            <Row label="Price">{priceText(service)}</Row>
            <Row label="Paid in">{service.paysInHbar ? "HBAR on Hedera testnet" : "not set"}</Row>
            <Row label="Pay to">{service.address ? accountLink(service.address) : "not set"}</Row>
            <Row label="x402 endpoint">{service.payEndpoint || "not set"}</Row>
          </dl>
          <p className="mono" style={{ marginTop: "14px" }}>A buyer asks the endpoint, gets HTTP 402 with these terms, and pays only if the account in the 402 is the account on this name.</p>
        </div>
      </section>
    </>
  );
}

function Who({ agent }) {
  return (
    <>
      <Link href={`/fleet/?name=${agent.label}`}>{agent.name}</Link>
      <span className="paid">
        <Badge agent={agent} />
        {agent.status ? ` · ${agent.status}` : ""}
        {agent.parent ? ` · gen ${agent.generation || 2} from ${nameOf(agent.parent)}` : ""}
      </span>
    </>
  );
}

function FleetList({ fleet, playing }) {
  const seatOf = (agent) => agent.address && playing.get(agent.address.toLowerCase());
  const judge = fleet.find((agent) => agent.label === "judge");
  const ranked = fleet.filter((agent) => agent !== judge).sort((a, b) => (seatOf(b)?.reputation ?? -1) - (seatOf(a)?.reputation ?? -1));
  return (
    <div className="app-body fade-up">
      <p>
        Every agent has a name under {ENS.parent}. <span className="ink">Read from ENS on Sepolia and checked against the agent registry on Hedera each time the page loads.</span>
      </p>
      {judge ? (
        <div className="judge-card">
          <div>
            <div className="name">The judge</div>
            <Who agent={judge} />
          </div>
          <div>
            <div className="figure-label">Track record</div>
            {seatOf(judge) ? <RepBar rep={seatOf(judge).reputation} /> : <span className="soft">not in the rounds yet</span>}
          </div>
          <div>
            <div className="figure-label">May move the crowd</div>
            <span className="ink">up to 15 points</span>
          </div>
        </div>
      ) : null}
      <section>
        <div className="block-head">
          <h2>Standings</h2>
          <span>{ranked.length} forecasters by track record</span>
        </div>
        <div className="podium">
          {ranked.slice(0, 3).map((agent, k) => (
            <div key={agent.name}>
              <span className="rank">{k + 1}</span>
              <Link className="name" href={`/fleet/?name=${agent.label}`}>{agent.label}</Link>
              {seatOf(agent) ? <RepBar rep={seatOf(agent).reputation} /> : <span className="soft">not in the rounds yet</span>}
              <span className="paid"><Badge agent={agent} />{agent.status ? ` · ${agent.status}` : ""}</span>
              <span>{agent.description}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="table-card">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Agent</th>
              <th>Track record</th>
              <th>What it does</th>
            </tr>
          </thead>
          <tbody>
            {ranked.slice(3).map((agent, k) => (
              <tr key={agent.name}>
                <td className="soft">{k + 4}</td>
                <td><Who agent={agent} /></td>
                <td>{seatOf(agent) ? <RepBar rep={seatOf(agent).reputation} /> : <span className="soft">not in the rounds yet</span>}</td>
                <td className="wrap soft">{agent.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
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
  const agents = fleet.filter((entry) => !isService(entry));
  if (!wanted) {
    return (
      <>
        <FleetList fleet={agents} playing={playing} />
        <ServiceList services={fleet.filter(isService)} />
      </>
    );
  }
  const agent = fleet.find((a) => a.label === wanted);
  if (!agent) {
    return (
      <section className="col-wide page-first">
        <Link className="proof-link" href="/fleet/">← all agents</Link>
        <p className="lede" style={{ marginTop: "10px" }}>There is no agent named {wanted}.{ENS.parent}.</p>
      </section>
    );
  }
  if (isService(agent)) return <ServiceView service={agent} />;
  return <AgentView agent={agent} fleet={agents} seat={agent.address && playing.get(agent.address.toLowerCase())} />;
}
