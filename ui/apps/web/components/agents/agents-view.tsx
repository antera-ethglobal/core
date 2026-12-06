"use client";

import { cn } from "@repo/ui/cn";
import { useEffect, useState } from "react";
import { ensParent, explainChecks, fetchFleet, isService, link, ROUNDS, type Named } from "../../lib/live";
import { useLive } from "../live/data";
import { HcsLink, SectionHead } from "../rounds/lib";
import { Replay } from "./replay";

export function AgentsView() {
  const { state } = useLive();
  const [fleet, setFleet] = useState<Named[]>([]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = () =>
      fetchFleet().then((list) => {
        setFleet(list);
        timer = setTimeout(load, list.length ? 60_000 : 5000);
      });
    void load();
    return () => clearTimeout(timer);
  }, []);

  if (!fleet.length) return <p className="px-6 type-body-sm text-fg-muted">Reading {ensParent} on Sepolia…</p>;

  const recordOf = (a: Named) => state?.agents.find((x) => x.address.toLowerCase() === a.address?.toLowerCase())?.reputation;
  const agents = fleet.filter((a) => !isService(a));
  const judge = agents.find((a) => a.label === "judge");
  const ranked = agents.filter((a) => a !== judge).sort((a, b) => (recordOf(b) ?? -1) - (recordOf(a) ?? -1));
  const services = fleet.filter(isService);

  return (
    <div className="flex flex-col gap-12 px-6 pt-1 pb-28">
      {judge && (
        <section className="flex flex-wrap items-center justify-between gap-6 rounded-xl p-6 inset-ring inset-ring-border">
          <div className="flex flex-col gap-1">
            <h2 className="type-title-3">The judge</h2>
            <Verified agent={judge} />
          </div>
          <Stat label="Track record" value={recordOf(judge)?.toFixed(2) ?? "—"} />
          <Stat label="May move the crowd" value="±15 pts" />
        </section>
      )}
      <section className="flex flex-col gap-4">
        <SectionHead title="Standings">{ranked.length} forecasters by track record · names from {ensParent}</SectionHead>
        <ol className="grid border-y border-border max-md:divide-y max-md:divide-border md:grid-cols-3 md:divide-x md:divide-border">
          {ranked.slice(0, 3).map((a, k) => (
            <li key={a.name} className="flex flex-col items-start gap-3 p-5">
              <span className="type-title-1 text-neutral-400">{k + 1}</span>
              <span className="type-title-3">{a.label}</span>
              <span className="type-body-sm tabular-nums">Track record {recordOf(a)?.toFixed(2) ?? "—"}</span>
              <Verified agent={a} />
              <span className="type-caption text-fg-muted">{a.description}</span>
            </li>
          ))}
        </ol>
        <div className="overflow-x-auto rounded-xl inset-ring inset-ring-border">
          <table className="w-full type-body-sm">
            <thead className="type-caption text-fg-muted">
              <tr className="h-10 border-b border-border text-left">
                <th className="pl-5 font-normal">#</th>
                <th className="px-4 font-normal">Agent</th>
                <th className="px-4 text-right font-normal">Track record</th>
                <th className="px-4 font-normal">What it does</th>
              </tr>
            </thead>
            <tbody>
              {ranked.slice(3).map((a, k) => (
                <tr key={a.name} className="border-b border-border/70">
                  <td className="pl-5 text-fg-muted">{k + 4}</td>
                  <td className="px-4 py-2.5">
                    <Verified agent={a} />
                  </td>
                  <td className="px-4 text-right tabular-nums">{recordOf(a)?.toFixed(2) ?? "—"}</td>
                  <td className="px-4 py-2.5 text-fg-muted">{a.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <Replay />
      {services.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHead title="Services the agents pay for">found by ENS name, paid over x402</SectionHead>
          {services.map((a) => (
            <div key={a.name} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 type-body-sm">
              <Verified agent={a} />
              <span className="text-fg-muted">{a.description}</span>
            </div>
          ))}
        </section>
      )}
      <Proof />
    </div>
  );
}

function Proof() {
  const items = [
    { label: "Rounds contract", note: ROUNDS.contractId, href: link("contract", ROUNDS.contractId) },
    { label: "Decision feed", note: "0.0.11748695, readable by any contract", href: link("contract", "0.0.11748695") },
    { label: "Decision log", note: `HCS topic ${ROUNDS.topicId}`, href: link("topic", ROUNDS.topicId) },
    { label: "ERC-8004 identities", note: "0.0.7919997", href: link("contract", "0.0.7919997") },
    { label: "ERC-8004 reputation", note: "0.0.7919998, a score per round", href: link("contract", "0.0.7919998") },
  ];
  return (
    <section className="flex flex-col gap-3">
      <SectionHead title="Check it yourself">every number on this site comes from these</SectionHead>
      {items.map((item) => (
        <div key={item.label} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 type-body-sm">
          <span>{item.label}</span>
          <span className="flex items-center gap-3 text-fg-muted">
            {item.note}
            <HcsLink href={item.href}>HashScan</HcsLink>
          </span>
        </div>
      ))}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="type-caption text-fg-muted">{label}</span>
      <span className="type-heading-sm tabular-nums">{value}</span>
    </div>
  );
}

function Verified({ agent }: { agent: Named }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span>{agent.name}</span>
      <span className="flex flex-wrap items-center gap-x-2 type-caption text-fg-muted" title={explainChecks(agent)}>
        {!isService(agent) && <span className={cn(agent.verified ? "text-success" : "text-danger")}>{agent.verified ? "✓ verified" : "not verified"}</span>}
        {agent.status && <span>{agent.status}</span>}
        {agent.address && <HcsLink href={link("account", agent.address)}>account</HcsLink>}
        {agent.agentId != null && <HcsLink href={link("contract", "0.0.7919997")}>{`ERC-8004 #${agent.agentId}`}</HcsLink>}
      </span>
    </span>
  );
}
