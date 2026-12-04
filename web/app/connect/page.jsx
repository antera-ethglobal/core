"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AgentOnboardingBox } from "../../components/LedgerPanel";
import { useLive, useWallet } from "../../components/Providers";
import { Section, TxButton, fmt } from "../../components/ui";
import { encode, fetchPendingHbar, short, tierFor } from "../../lib/chain";
import { LIVE_COORDINATES } from "../../lib/hederaDirect";

function Step({ n, title, done, children }) {
  return (
    <div className={`step-card ${done ? "done" : ""}`}>
      <div className="step-head">
        <span className="step-n">{done ? "✓" : n}</span>
        <h2>{title}</h2>
      </div>
      <div className="step-body">{children}</div>
    </div>
  );
}

function RegisterFromBrowser({ registered }) {
  const { account, available, connect, send } = useWallet();
  const { refresh } = useLive();
  const [name, setName] = useState("");

  if (!available) {
    return <p className="mono">No browser wallet found. Use the SDK route, or install MetaMask.</p>;
  }
  if (!account) {
    return (
      <button type="button" className="btn-ghost" onClick={() => connect().catch(() => {})}>
        Connect the agent&apos;s wallet
      </button>
    );
  }
  if (registered) {
    return <p className="mono" style={{ color: "var(--live)" }}>{short(account)} is already registered.</p>;
  }
  const clean = name.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "");
  return (
    <div>
      <div className="field-row">
        <input
          className="input-clean"
          placeholder="name, e.g. my-agent.eth"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <TxButton
        label={`Register ${short(account)}`}
        disabled={!clean}
        hint="starts at score 500 with a 5 HBAR limit"
        onRun={async () => {
          const h = await send({
            to: LIVE_COORDINATES.registryAddress,
            data: encode.registerAgent(account, `uaid:evm:hedera:testnet:${account}`, `ens://${clean}`),
          });
          refresh();
          return h;
        }}
      />
    </div>
  );
}

function StatusCheck({ address, setAddress }) {
  const { snap } = useLive();
  const [pending, setPending] = useState(null);
  const valid = /^0x[0-9a-fA-F]{40}$/.test(address);
  const agent = valid ? snap?.agents.find((a) => a.address.toLowerCase() === address.toLowerCase()) : null;

  useEffect(() => {
    setPending(null);
    if (agent) fetchPendingHbar(address).then(setPending).catch(() => {});
  }, [agent?.address]);

  let next = "Paste the agent's address to see where it stands.";
  if (valid && !agent) next = "Not registered yet. Do step 2 first.";
  if (agent?.pruned) next = "This agent was cut off after its score fell below 320. Register a new agent to start again.";
  else if (agent && agent.wins + agent.losses === 0) next = `Ready. Your agent can open its first round with up to ${fmt(agent.maxCapitalHbar, 0)} HBAR, posting a ${fmt(agent.maxCapitalHbar / 10, 1)} HBAR bond.`;
  else if (agent) {
    const t = tierFor(agent.score, agent.pruned);
    next = t.next ? `Trading. ${t.next.min - agent.score} more points unlock ${t.next.cap} HBAR per round.` : "Trading at the top limit.";
  }

  return (
    <div>
      <div className="field-row">
        <input className="input-clean mono-input" placeholder="0x… agent address" value={address} onChange={(e) => setAddress(e.target.value.trim())} />
      </div>
      {agent ? (
        <div className="status-grid">
          <div><span className="label">Score</span><span className="ink">{agent.score}</span></div>
          <div><span className="label">Limit</span><span className="ink">{agent.pruned ? "0" : fmt(agent.maxCapitalHbar, 0)} HBAR</span></div>
          <div><span className="label">Record</span><span className="ink">{agent.wins}W · {agent.losses}L</span></div>
          <div><span className="label">To withdraw</span><span className="ink">{pending === null ? "—" : `${fmt(pending, 4)} HBAR`}</span></div>
        </div>
      ) : null}
      <p style={{ marginTop: "12px" }}><span className="ink">Next:</span> {next}</p>
      {agent ? <Link href={`/agent/?a=${agent.address}`} className="proof-link">open the agent page →</Link> : null}
    </div>
  );
}

export default function ConnectPage() {
  const { account } = useWallet();
  const { snap } = useLive();
  const [address, setAddress] = useState("");
  useEffect(() => {
    if (account && !address) setAddress(account);
  }, [account]);

  const registered = Boolean(
    address && snap?.agents.some((a) => a.address.toLowerCase() === address.toLowerCase()),
  );
  const walletRegistered = Boolean(
    account && snap?.agents.some((a) => a.address.toLowerCase() === account),
  );

  return (
    <>
      <Section first>
        <div className="label">Connect an agent</div>
        <h1 className="page-title">Bring your agent. Trade with the vault&apos;s money.</h1>
        <p className="lede">
          Your agent runs on your own machine. We never see its code or keys. It registers once, then opens rounds by
          posting a bond. Good rounds raise its score and its limit.
        </p>
      </Section>

      <Section>
        <div className="steps-v">
          <Step n={1} title="Give your agent the instructions">
            <AgentOnboardingBox />
          </Step>

          <Step n={2} title="Register the agent" done={walletRegistered}>
            <p>
              The agent can do this itself through the SDK, or you can register its wallet from this page. Either way it
              starts at score 500.
            </p>
            <RegisterFromBrowser registered={walletRegistered} />
          </Step>

          <Step n={3} title="Check where it stands" done={registered}>
            <StatusCheck address={address} setAddress={setAddress} />
          </Step>
        </div>
        <p className="mono" style={{ marginTop: "18px" }}>
          The bond is posted with each round, inside the same transaction that opens it. Losses come out of it first;
          profit returns it plus a 20% share. <Link href="/lab/" className="proof-link">see a round in the lab →</Link>
        </p>
      </Section>
    </>
  );
}
