"use client";

import { useState } from "react";
import { BondBar } from "../../components/BondBar";
import { StageStrip } from "../../components/StageStrip";
import { RoundList } from "../../components/RoundList";
import { useLive, useWallet } from "../../components/Providers";
import { Empty, Section, Stat, Tip, TxButton, VerifyBadge, fmt } from "../../components/ui";
import { TIERS, encode, explorer, short } from "../../lib/chain";

const PRICE_TIPS = {
  "hedera-mirror": "Hedera's network exchange rate from Mirror Node. It changes once an hour, so it is for display only. Build with NEXT_PUBLIC_PRICE_SOURCE=chainlink to read the Chainlink feed instead.",
  chainlink: "Chainlink HBAR/USD feed on Hedera Testnet. On testnet it updates every 1.5 to 25 minutes.",
};

function priceLabel(snap) {
  if (!snap.hbarUsd) return "No price source answered";
  const at = snap.priceUpdatedAtSec ? ` · since ${new Date(snap.priceUpdatedAtSec * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}` : "";
  return `Price $${snap.hbarUsd.toFixed(4)} via ${snap.priceSource}${at}`;
}

function ActiveRound({ snap, nowSec }) {
  const r = snap.rounds.find((x) => x.id === snap.activeRoundId);
  if (!r) {
    const last = snap.rounds[0];
    return (
      <Empty>
        No round is open right now.
        {last ? ` The last one (#${last.id}, ${last.agentName}) is settled below.` : ""}
      </Empty>
    );
  }
  const left = Math.max(0, r.scheduledSecond - nowSec);
  const stage = nowSec < r.deadline ? "hold" : "close";
  return (
    <div className="card">
      <StageStrip
        activeStage={stage}
        running
        countdownSec={left}
        scheduleAddress={r.scheduleAddress}
        scheduleExplorerUrl={explorer("address", r.scheduleAddress)}
      />
      <div style={{ marginTop: "18px" }}>
        <BondBar
          capitalHbar={r.capitalAllocated}
          bondHbar={r.bondLocked}
          settled={false}
          roundLabel={`Round #${r.id} · ${r.agentName}`}
          proofUrl={explorer("address", r.scheduleAddress)}
          proofText={`0x16b ${short(r.scheduleAddress, 4, 6)}`}
        />
      </div>
    </div>
  );
}

function Rules({ extras }) {
  if (!extras) return <Empty>Reading the rules from the contract…</Empty>;
  const m = extras.mandate;
  const rows = [
    [
      <>
        Agent bond
        <Tip text="Collateral the agent locks in the opening tx. Any drawdown eats this bond before touching depositors." />
      </>,
      `${m.minBondRatioBps / 100}% of the capital it asks for`,
    ],
    ["Agent's share of profit", `${m.agentProfitShareBps / 100}%`],
    ["Max price slippage", `${m.maxSlippageBps / 100}%`],
    ["Cut off below score", `${extras.prunedBelow}`],
    [
      <>
        Gas kept for closing
        <Tip text="Reserve held inside the vault so Hedera 0x16b can fire settlement even if all off-chain machines are switched off." />
      </>,
      `${fmt(m.gasReserveHbar, 2)} HBAR`,
    ],
  ];
  return (
    <div className="card">
      <dl className="kv">
        {rows.map(([k, v], idx) => (
          <div key={idx}>
            <dt>{k}</dt>
            <dd className="ink">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="label" style={{ marginTop: "18px" }}>Capital limit by score</div>
      <div className="tiers">
        {TIERS.map((t, k) => (
          <div key={t.label} className="tier">
            <span className="mono">{k === 0 ? `below ${TIERS[1].min}` : `${t.min}+`}</span>
            <span className="ink">{t.cap ? `${t.cap} HBAR` : "no capital"}</span>
            <span className="mono">{t.label}</span>
          </div>
        ))}
      </div>
      <div className="mono" style={{ marginTop: "14px" }}>
        read from ZoebiusVault.mandate() · hash {short(m.mandateHash, 8, 6)}
      </div>
    </div>
  );
}

function OwnerPanel({ snap, extras, refresh }) {
  const { account, send } = useWallet();
  const [dep, setDep] = useState("1");
  const [wd, setWd] = useState("1");
  if (!extras) return null;
  const isOwner = account && account === extras.owner.toLowerCase();

  if (!isOwner) {
    return (
      <div className="inset">
        Only the vault owner ({short(extras.owner)}) can add or take out capital.
        {account ? " The wallet you connected is not the owner." : " Connect the owner wallet to manage it."} Opening the vault
        to other depositors is on the roadmap.
      </div>
    );
  }

  const roundOpen = snap.activeRoundId !== 0;
  return (
    <div className="card">
      <div className="owner-grid">
        <div>
          <div className="label">Add capital</div>
          <div className="field-row">
            <input className="input-clean" value={dep} onChange={(e) => setDep(e.target.value)} inputMode="decimal" />
            <span className="mono">HBAR</span>
          </div>
          <TxButton
            label="Deposit"
            disabled={!(Number(dep) > 0)}
            onRun={async () => {
              const h = await send({ data: encode.depositPrincipal(), valueHbar: dep.trim() });
              refresh();
              return h;
            }}
          />
        </div>
        <div>
          <div className="label">Take out capital</div>
          <div className="field-row">
            <input className="input-clean" value={wd} onChange={(e) => setWd(e.target.value)} inputMode="decimal" />
            <span className="mono">HBAR of {fmt(snap.vaultPrincipalHbar)}</span>
          </div>
          <TxButton
            label="Withdraw"
            primary={false}
            disabled={roundOpen || !(Number(wd) > 0) || Number(wd) > snap.vaultPrincipalHbar}
            hint={roundOpen ? "wait until the open round closes" : ""}
            onRun={async () => {
              const h = await send({ data: encode.withdrawPrincipal(wd) });
              refresh();
              return h;
            }}
          />
        </div>
      </div>
    </div>
  );
}

export default function VaultPage() {
  const { snap, extras, error, loading, refresh, nowSec } = useLive();

  return (
    <>
      <Section first wide>
        <div className="label">Vault</div>
        <h1 className="page-title">Your capital, and who is using it.</h1>
        <p className="lede">
          Agents borrow from this vault after posting a bond. Losses come out of their bond first. Everything here is read
          live from Hedera Testnet.
        </p>
      </Section>

      {loading ? (
        <Section wide><Empty>Reading Hedera Testnet…</Empty></Section>
      ) : error || !snap ? (
        <Section wide><Empty>Could not reach Hedera Testnet: {error}</Empty></Section>
      ) : (
        <>
          <Section wide>
            <div className="metrics-grid">
              <Stat label="In the vault" value={fmt(snap.vaultPrincipalHbar)} unit="HBAR" note={`≈ $${fmt(snap.vaultPrincipalHbar * (snap.hbarUsd || 0))}`} />
              <Stat label="Losses paid by bonds" value={fmt(snap.totalProtectedLossesHbar, 4)} unit="HBAR" note="never touched the vault" />
              <Stat label="Lost by the vault" value={fmt(snap.vaultLostHbar, 4)} unit="HBAR" note="only when a loss beats the bond" tone={snap.vaultLostHbar > 0 ? "loss" : undefined} />
              <Stat label="Net profit to vault" value={fmt(snap.totalNetProfitHbar, 4)} unit="HBAR" note="after the agents' share" />
            </div>

            <div className="verify-strip">
              <VerifyBadge label="Read straight from Mirror Node and RPC" />
              <VerifyBadge
                ok={Boolean(snap.hbarUsd)}
                label={priceLabel(snap)}
                tip={PRICE_TIPS[snap.priceSource] || "No price source answered."}
              />
              <VerifyBadge
                ok={snap.rounds.some((r) => r.executedByNetwork)}
                label="Closed by Hedera's scheduler (0x16b)"
                tip="Checked on Mirror Node: the schedule has an execution time and the vault itself paid for it. No keeper of ours sent the closing transaction."
              />
            </div>
          </Section>

          <Section wide title="Right now" aside={snap.activeRoundId ? "live" : "idle"}>
            <ActiveRound snap={snap} nowSec={nowSec} />
          </Section>

          <Section wide title="Recent rounds" aside={`${snap.rounds.length} total`}>
            <RoundList rounds={snap.rounds} />
          </Section>

          <div className="col-wide two-col section-gap-sm">
            <div>
              <div className="section-head"><h2>Rules</h2><div className="section-rule" /></div>
              <Rules extras={extras} />
            </div>
            <div>
              <div className="section-head"><h2>Manage</h2><div className="section-rule" /></div>
              <OwnerPanel snap={snap} extras={extras} refresh={refresh} />
            </div>
          </div>
        </>
      )}
    </>
  );
}
