"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LIVE_COORDINATES,
  checkServiceHealth,
  fetchLiveChainSnapshot,
  killWorkerService,
  subscribeServiceEvents,
  triggerLiveRound,
} from "../lib/hederaDirect";
import {
  MOCK_PRESETS,
  allowanceForScore,
  computeBrierDelta,
  computeFirstLossWaterfall,
  createInitialMockState,
} from "../lib/mockEngine";
import { BondBar } from "./BondBar";
import { StageStrip } from "./StageStrip";
import { ArchitectureDiagram } from "./ArchitectureDiagram";
import { AgentScoreGrid } from "./AgentScoreGrid";
import { LedgerPanel } from "./LedgerPanel";
import { CollectiveLab } from "./CollectiveLab";
import { SectionHeader } from "./ui";


const SERVICE_PORT = new URL(LIVE_COORDINATES.defaultServiceUrl).port;

export function LabApp() {
  const [mode, setMode] = useState("mock");

  const [liveSnap, setLiveSnap] = useState(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState("");
  const [selectedLiveRoundId, setSelectedLiveRoundId] = useState(null);

  const [serviceStatus, setServiceStatus] = useState({ online: false, checked: false });
  const [serviceBusy, setServiceBusy] = useState(false);
  const [serviceNotice, setServiceNotice] = useState("");
  const [liveStageOverride, setLiveStageOverride] = useState(null);
  const [liveCapitalInput, setLiveCapitalInput] = useState(2);
  const [liveHorizonInput, setLiveHorizonInput] = useState(45);
  const [pulledPlugInSession, setPulledPlugInSession] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const [mockState, setMockState] = useState(() => createInitialMockState());
  const [selectedMockRoundId, setSelectedMockRoundId] = useState(2);
  const [mockRun, setMockRun] = useState({
    running: false,
    stage: "score",
    countdownSec: null,
    workersOffline: true,
    scheduleAddress: "0x0000000000000000000000000000000000b2f102",
  });
  const [mockForm, setMockForm] = useState({
    agentKey: "reckless",
    capitalHbar: 10,
    confidencePct: 91,
    returnPct: -6,
    pullPlug: true,
  });
  const [newAgentName, setNewAgentName] = useState("");
  const mockTimersRef = useRef([]);

  useEffect(() => {
    const t = setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const refreshLive = useCallback(async () => {
    try {
      const snap = await fetchLiveChainSnapshot();
      setLiveSnap(snap);
      setLiveError("");
      if (snap.rounds.length > 0) {
        setSelectedLiveRoundId((prev) => prev ?? snap.rounds[0].id);
      }
      if (snap.activeRoundId === 0) {
        setLiveStageOverride(null);
      }
    } catch (err) {
      setLiveError(err.message || "Unable to reach Hedera Testnet");
    } finally {
      setLiveLoading(false);
    }
  }, []);

  const probeService = useCallback(async () => {
    const status = await checkServiceHealth();
    setServiceStatus({ ...status, checked: true });
    return status;
  }, []);

  useEffect(() => {
    refreshLive();
    probeService();
  }, [refreshLive, probeService]);

  useEffect(() => {
    if (mode !== "live") return undefined;
    const intervalMs = liveSnap?.activeRoundId ? 4500 : 16000;
    const id = setInterval(() => {
      refreshLive();
    }, intervalMs);
    return () => clearInterval(id);
  }, [mode, liveSnap?.activeRoundId, refreshLive]);

  useEffect(() => {
    if (!serviceStatus.online) return undefined;
    const unsub = subscribeServiceEvents(
      LIVE_COORDINATES.defaultServiceUrl,
      (ev) => {
        if (ev.type === "STAGE_CHANGED" && ev.stage) {
          setLiveStageOverride(ev.stage);
        }
        if (ev.type === "ALLOCATOR_DECIDED") {
          setServiceNotice(ev.reason || "Allocator selected agent");
        }
        if (ev.type === "POSITION_OPENED") {
          setLiveStageOverride("hold");
          setServiceNotice(
            `Opened round #${ev.round?.roundId || ""} · 0x16b booked at ${ev.round?.scheduleAddress || ""}`,
          );
          refreshLive();
        }
        if (ev.type === "SERVICE_KILLED") {
          setPulledPlugInSession(true);
          setServiceStatus({ online: false, checked: true });
          setServiceNotice(
            `Worker service (:${SERVICE_PORT}) terminated. Static client continues reading Hedera directly.`,
          );
        }
      },
      () => {
        setServiceStatus({ online: false, checked: true });
      },
    );
    return unsub;
  }, [serviceStatus.online, refreshLive]);

  useEffect(() => {
    return () => {
      for (const id of mockTimersRef.current) clearTimeout(id);
    };
  }, []);

  const handleOpenLiveRound = async () => {
    setServiceBusy(true);
    setServiceNotice("Collecting sealed agent offers and submitting to Hedera Testnet...");
    try {
      const res = await triggerLiveRound(LIVE_COORDINATES.defaultServiceUrl, {
        capitalHbar: Number(liveCapitalInput),
        horizonSec: Number(liveHorizonInput),
      });
      setServiceNotice(
        `Live Round #${res.opened?.roundId} opened on Hedera. You can pull the plug now.`,
      );
      await refreshLive();
      if (res.opened?.roundId) {
        setSelectedLiveRoundId(res.opened.roundId);
      }
    } catch (err) {
      setServiceNotice(err.message || "Live round failed");
    } finally {
      setServiceBusy(false);
    }
  };

  const handleKillService = async () => {
    setServiceBusy(true);
    try {
      await killWorkerService(LIVE_COORDINATES.defaultServiceUrl);
      setPulledPlugInSession(true);
      setServiceStatus({ online: false, checked: true });
      setServiceNotice(
        `Plug pulled: Node service (:${SERVICE_PORT}) stopped. Browser continues tracking 0x16b directly on Hedera.`,
      );
    } catch {
      setServiceStatus({ online: false, checked: true });
    } finally {
      setServiceBusy(false);
    }
  };

  const executeMockRound = useCallback(
    (overrideParams = null) => {
      if (mockRun.running) return;
      for (const t of mockTimersRef.current) clearTimeout(t);
      mockTimersRef.current = [];

      const params = overrideParams || mockForm;
      const agent =
        mockState.agents.find((a) => a.key === params.agentKey && !a.pruned) ||
        mockState.agents.find((a) => !a.pruned);

      if (!agent) return;

      const requestedCap = Math.min(
        Math.max(1, Number(params.capitalHbar || 5)),
        Math.max(1, agent.maxCapitalHbar),
      );
      const confidenceBps = Math.min(
        9500,
        Math.max(5500, Math.round(Number(params.confidencePct || 78) * 100)),
      );
      const returnPct = Number(params.returnPct ?? -6);
      const pullPlug = Boolean(params.pullPlug);
      const nextRoundId = (mockState.rounds[0]?.id || 0) + 1;
      const mockSchedule = `0x0000000000000000000000000000000000b2f${String(110 + nextRoundId).padStart(3, "0")}`;

      setMockRun({
        running: true,
        stage: "bond",
        countdownSec: null,
        workersOffline: false,
        scheduleAddress: mockSchedule,
      });

      const queue = (ms, fn) => {
        const id = setTimeout(fn, ms);
        mockTimersRef.current.push(id);
      };

      queue(550, () => {
        setMockRun((prev) => ({ ...prev, stage: "open" }));
      });

      queue(1150, () => {
        setMockRun((prev) => ({
          ...prev,
          stage: "hold",
          countdownSec: 3,
          workersOffline: pullPlug,
        }));
      });

      queue(1850, () => {
        setMockRun((prev) => ({ ...prev, countdownSec: 2 }));
      });

      queue(2550, () => {
        setMockRun((prev) => ({ ...prev, countdownSec: 1 }));
      });

      queue(3250, () => {
        setMockRun((prev) => ({ ...prev, stage: "close", countdownSec: 0 }));
      });

      queue(3950, () => {
        const wf = computeFirstLossWaterfall({
          capitalHbar: requestedCap,
          returnPct,
        });
        const scoreDelta = computeBrierDelta(wf.profitable, confidenceBps);
        const updatedScore = Math.max(0, Math.min(1000, agent.score + scoreDelta));
        const nowPruned = updatedScore < 320;

        setMockState((prev) => {
          const seqOpen = prev.nextSequence;
          const seqClose = prev.nextSequence + 1;

          const updatedAgents = prev.agents.map((a) => {
            if (a.key !== agent.key) return a;
            return {
              ...a,
              score: updatedScore,
              wins: a.wins + (wf.profitable ? 1 : 0),
              losses: a.losses + (wf.profitable ? 0 : 1),
              pruned: nowPruned,
              maxCapitalHbar: allowanceForScore(updatedScore, nowPruned),
            };
          });

          const roundRecord = {
            id: nextRoundId,
            agent: agent.address,
            agentName: agent.ensName,
            capitalAllocated: wf.capitalAllocated,
            bondLocked: wf.bondLocked,
            capitalReturned: wf.capitalReturned,
            bondSlashed: wf.bondSlashed,
            agentReward: wf.agentReward,
            grossDelta: wf.grossDelta,
            vaultImpact: wf.vaultImpact,
            vaultProtected: wf.vaultProtected,
            confidenceBps,
            settled: true,
            open: false,
            scheduleAddress: mockSchedule,
            openTxHash: `0x${(nextRoundId * 918273645).toString(16).padStart(12, "a")}${"c40219e8f103b742d9a1605e88b1204f9c3170d2e4118a90bc12".slice(0, 52)}`,
            hcsSequence: seqClose,
            scoreDelta,
            newScore: updatedScore,
            wasPruned: nowPruned,
            workersOfflineDuringClose: pullPlug,
            rationale:
              params.rationale ||
              `${returnPct >= 0 ? "+" : ""}${returnPct.toFixed(1)}% market move · ${
                pullPlug ? "settled by 0x16b with workers off" : "settled by 0x16b schedule"
              }`,
          };

          const newHcs = [
            {
              sequence: seqClose,
              consensusTimestamp: "mock · just now",
              payload: {
                type: "ROUND_SETTLED_0X16B",
                roundId: nextRoundId,
                agent: agent.ensName,
                bondSlashedHbar: wf.bondSlashed,
                agentRewardHbar: wf.agentReward,
                newScore: updatedScore,
                pruned: nowPruned,
                settledByNetwork: true,
              },
            },
            {
              sequence: seqOpen,
              consensusTimestamp: "mock · t-3s",
              payload: {
                type: "UNDERWRITE_OPENED",
                roundId: nextRoundId,
                agent: agent.ensName,
                capitalHbar: wf.capitalAllocated,
                bondHbar: wf.bondLocked,
                schedule: mockSchedule,
              },
            },
            ...prev.hcsMessages,
          ];

          return {
            ...prev,
            vaultPrincipalHbar: Number((prev.vaultPrincipalHbar + wf.vaultImpact).toFixed(4)),
            totalProtectedLossesHbar: Number(
              (prev.totalProtectedLossesHbar + wf.bondSlashed).toFixed(4),
            ),
            totalNetProfitHbar: Number(
              (prev.totalNetProfitHbar + Math.max(0, wf.vaultImpact)).toFixed(4),
            ),
            vaultLostHbar: Number((prev.vaultLostHbar + wf.vaultOverflowLoss).toFixed(4)),
            nextSequence: seqClose + 1,
            agents: updatedAgents,
            rounds: [roundRecord, ...prev.rounds],
            hcsMessages: newHcs,
          };
        });

        setSelectedMockRoundId(nextRoundId);
        setMockRun((prev) => ({
          ...prev,
          running: false,
          stage: "score",
          countdownSec: null,
        }));
      });
    },
    [mockForm, mockRun.running, mockState.agents, mockState.rounds],
  );

  const handlePresetClick = (preset) => {
    const targetAgent =
      mockState.agents.find((a) => a.key === preset.agentKey && !a.pruned) ||
      mockState.agents.find((a) => !a.pruned);
    const nextParams = {
      agentKey: targetAgent ? targetAgent.key : preset.agentKey,
      capitalHbar: preset.capitalHbar,
      confidencePct: Math.round(preset.confidenceBps / 100),
      returnPct: preset.returnPct,
      pullPlug: preset.pullPlugAtHold,
      rationale: preset.rationale,
    };
    setMockForm(nextParams);
    executeMockRound(nextParams);
  };

  const handleRegisterMockAgent = (e) => {
    e.preventDefault();
    const trimmed = newAgentName.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "");
    if (!trimmed) return;
    const ensName = trimmed.endsWith(".eth") ? trimmed : `${trimmed}.alphadesk.eth`;
    const idx = mockState.agents.length + 1;
    const addr = `0x${(idx * 7712391).toString(16).padStart(8, "b")}82d14c903f1e772a09b412c8e0019a${String(idx).padStart(2, "0")}`;
    const key = `ext_${Date.now()}`;

    setMockState((prev) => ({
      ...prev,
      nextSequence: prev.nextSequence + 1,
      agents: [
        {
          key,
          ensName,
          address: addr,
          uaid: `uaid:aid:zoebius:${trimmed};uid=ext-${idx}`,
          score: 500,
          wins: 0,
          losses: 0,
          registered: true,
          pruned: false,
          maxCapitalHbar: 5,
        },
        ...prev.agents,
      ],
      hcsMessages: [
        {
          sequence: prev.nextSequence,
          consensusTimestamp: "mock · just now",
          payload: {
            type: "AGENT_REGISTERED",
            ensName,
            address: addr,
            startingScore: 500,
            maxCapitalHbar: 5,
          },
        },
        ...prev.hcsMessages,
      ],
    }));
    setMockForm((prev) => ({ ...prev, agentKey: key, capitalHbar: 5 }));
    setNewAgentName("");
  };

  const isLive = mode === "live";
  const isCollective = mode === "collective";
  const activeData = isLive ? liveSnap : mockState;


  const activeRounds = activeData?.rounds || [];
  const selectedRoundId = isLive ? selectedLiveRoundId : selectedMockRoundId;
  const inspectedRound = useMemo(() => {
    if (!activeRounds.length) return null;
    return activeRounds.find((r) => r.id === selectedRoundId) || activeRounds[0];
  }, [activeRounds, selectedRoundId]);

  const liveActiveRound = useMemo(() => {
    if (!liveSnap?.activeRoundId) return null;
    return liveSnap.rounds.find((r) => r.id === liveSnap.activeRoundId) || null;
  }, [liveSnap]);

  const computedLiveStage = useMemo(() => {
    if (liveStageOverride && !liveActiveRound) return liveStageOverride;
    if (liveActiveRound) {
      const rem = liveActiveRound.scheduledSecond - nowSec;
      return rem > 0 ? "hold" : "close";
    }
    return "score";
  }, [liveStageOverride, liveActiveRound, nowSec]);

  const liveCountdown = liveActiveRound
    ? Math.max(0, liveActiveRound.scheduledSecond - nowSec)
    : null;


  return (
    <div style={{ paddingBottom: "96px" }}>
      <main>
        <section className="col-wide fade-up" style={{ paddingTop: "56px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "16px", flexWrap: "wrap" }}>
            <div>
              <div className="label">Lab</div>
              <h1 style={{ fontSize: "32px", lineHeight: "38px", marginTop: "6px" }}>Watch a round, break things, check the proof.</h1>
              <p style={{ marginTop: "10px", maxWidth: "620px" }}>
                <span className="ink">Simulator</span> tests single-agent bonds,{" "}
                <span className="ink">Collective (5 agents)</span> lets five agents vote with bonds while the vault learns whom to trust, and{" "}
                <span className="ink">Live</span> talks to the worker service and Hedera Testnet.
              </p>
            </div>
            <div className="mode-switch" role="tablist" aria-label="Lab mode">
              <button type="button" className={`mode-btn ${mode === "mock" ? "active" : ""}`} onClick={() => setMode("mock")}>
                Simulator
              </button>
              <button type="button" className={`mode-btn ${isCollective ? "active" : ""}`} onClick={() => setMode("collective")}>
                Collective (5 agents)
              </button>
              <button type="button" className={`mode-btn ${isLive ? "active" : ""}`} onClick={() => setMode("live")}>
                Live · Testnet
              </button>
            </div>
          </div>
        </section>

        {isCollective ? (
          <CollectiveLab />
        ) : (
          <>
        <section className="col-narrow" style={{ paddingTop: "40px" }}>
          <div>
            <BondBar
              capitalHbar={inspectedRound ? inspectedRound.capitalAllocated : 10}
              bondHbar={inspectedRound ? inspectedRound.bondLocked : 1}
              bondSlashedHbar={inspectedRound ? inspectedRound.bondSlashed : 0}
              agentRewardHbar={inspectedRound ? inspectedRound.agentReward : 0}
              vaultOverflowLossHbar={
                inspectedRound && inspectedRound.vaultImpact < 0
                  ? Math.abs(inspectedRound.vaultImpact)
                  : 0
              }
              settled={inspectedRound ? inspectedRound.settled : true}
              roundLabel={
                inspectedRound
                  ? `Round #${inspectedRound.id} · ${inspectedRound.agentName}`
                  : "Mandate baseline"
              }
              proofUrl={
                isLive && inspectedRound?.scheduleAddress
                  ? `${LIVE_COORDINATES.explorerBaseUrl}/address/${inspectedRound.scheduleAddress}`
                  : ""
              }
              proofText={
                isLive && inspectedRound?.scheduleAddress
                  ? `0x16b ${inspectedRound.scheduleAddress.slice(0, 6)}…${inspectedRound.scheduleAddress.slice(-6)}`
                  : ""
              }
            />
          </div>

          {inspectedRound?.vaultProtected ? (
            <div className="prism-edge fade-up" style={{ marginTop: "16px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span
                    style={{
                      width: "7px",
                      height: "7px",
                      borderRadius: "50%",
                      background: "var(--live)",
                      display: "inline-block",
                    }}
                  />
                  <span style={{ fontWeight: 600, color: "var(--ink)", fontSize: "13.5px" }}>
                    Vault protected · First-loss bond absorbed 100% of drawdown
                  </span>
                </div>
                <span className="mono">
                  Round #{inspectedRound.id} · −{inspectedRound.bondSlashed.toFixed(4)} HBAR from
                  agent bond · 0.0000 HBAR from vault
                </span>
              </div>
              <p style={{ marginTop: "6px", fontSize: "13px" }}>
                {inspectedRound.agentName} closed below entry via autonomous{" "}
                <span className="mono-ink">0x16b</span> execution. Vault depositors kept every
                tinybar of principal while the uncalibrated agent absorbed the slash.
              </p>
            </div>
          ) : null}
        </section>

        <section className="col-wide section-gap">
          <SectionHeader
            tag={isLive ? "LIVE.chain-direct" : "SIMULATOR.client"}
            title={isLive ? "Live Vault & Decoupled Worker Control" : "Interactive Round Simulator"}
          />

          <div className="metrics-grid" style={{ marginBottom: "14px" }}>
            <div className="card">
              <div className="label">Vault principal</div>
              <div style={{ marginTop: "8px" }}>
                <span className="hero-num">
                  {activeData ? activeData.vaultPrincipalHbar.toFixed(2) : "—"}
                </span>
                <span className="hero-unit">HBAR</span>
              </div>
              <div className="mono" style={{ marginTop: "6px" }}>
                {isLive ? "ZoebiusVault.vaultPrincipal()" : "mock · compounded principal"}
              </div>
            </div>

            <div className="card">
              <div className="label">Losses absorbed by bonds</div>
              <div style={{ marginTop: "8px" }}>
                <span className="hero-num">
                  {activeData ? activeData.totalProtectedLossesHbar.toFixed(4) : "—"}
                </span>
                <span className="hero-unit">HBAR</span>
              </div>
              <div className="mono" style={{ marginTop: "6px" }}>
                shielded from depositors
              </div>
            </div>

            <div className="card">
              <div className="label">Vault principal lost</div>
              <div style={{ marginTop: "8px" }}>
                <span className="hero-num">
                  {activeData ? activeData.vaultLostHbar.toFixed(4) : "—"}
                </span>
                <span className="hero-unit">HBAR</span>
              </div>
              <div className="mono" style={{ marginTop: "6px" }}>
                {activeData && activeData.vaultLostHbar === 0
                  ? "100% principal intact"
                  : "tail overflow beyond 10% bond"}
              </div>
            </div>

            <div className="card">
              <div className="label">{isLive ? "Chain read latency" : "Oracle reference"}</div>
              <div style={{ marginTop: "8px" }}>
                <span className="hero-num">
                  {isLive
                    ? liveSnap
                      ? `${liveSnap.latencyMs}`
                      : "—"
                    : `$${mockState.hbarUsd.toFixed(4)}`}
                </span>
                <span className="hero-unit">{isLive ? "ms" : "HBAR/USD"}</span>
              </div>
              <div className="mono" style={{ marginTop: "6px" }}>
                {isLive ? "direct browser RPC + Mirror" : "mock · Chainlink feed"}
              </div>
            </div>
          </div>

          <StageStrip
            activeStage={isLive ? computedLiveStage : mockRun.stage}
            running={isLive ? Boolean(liveActiveRound || liveStageOverride) : mockRun.running}
            countdownSec={isLive ? liveCountdown : mockRun.countdownSec}
            scheduleAddress={
              isLive
                ? liveActiveRound?.scheduleAddress || inspectedRound?.scheduleAddress || ""
                : mockRun.scheduleAddress || inspectedRound?.scheduleAddress || ""
            }
            scheduleExplorerUrl={
              isLive && (liveActiveRound?.scheduleAddress || inspectedRound?.scheduleAddress)
                ? `${LIVE_COORDINATES.explorerBaseUrl}/address/${
                    liveActiveRound?.scheduleAddress || inspectedRound?.scheduleAddress
                  }`
                : ""
            }
            workersOffline={
              isLive
                ? pulledPlugInSession || !serviceStatus.online
                : mockRun.running
                ? mockRun.workersOffline
                : Boolean(inspectedRound?.workersOfflineDuringClose)
            }
          />

          {isLive ? (
            <div className="card" style={{ marginTop: "12px" }}>
              <div className="split-banner">
                <div className="inset">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                    <span className="label">Client layer (Browser SPA)</span>
                    <span className="status-tag status-won">ONLINE · DIRECT</span>
                  </div>
                  <p style={{ marginTop: "6px", fontSize: "12.5px" }}>
                    Static Next.js export reading Hashio JSON-RPC and Hedera Mirror Node directly.
                    Never touches private keys and stays alive when backend servers die.
                  </p>
                </div>

                <div className="inset">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                    <span className="label">Service layer (Node :{SERVICE_PORT})</span>
                    <span
                      className={`status-tag ${
                        serviceStatus.online ? "status-won" : "status-retired"
                      }`}
                    >
                      {serviceStatus.online ? "ONLINE · SSE" : "OFFLINE · SERVERLESS"}
                    </span>
                  </div>
                  <p style={{ marginTop: "6px", fontSize: "12.5px" }}>
                    {serviceStatus.online
                      ? "Decoupled signer worker connected over SSE. Can submit live testnet rounds or terminate itself for the pull-the-plug test."
                      : "Worker process is off. Start it locally with `node src/service/server.js` only when you want agents to sign a new live round."}
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  marginTop: "16px",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <button type="button" className="btn-ghost" onClick={refreshLive}>
                    Refresh Hedera State
                  </button>
                  <button type="button" className="btn-ghost" onClick={probeService}>
                    Check Service (:{SERVICE_PORT})
                  </button>

                  {serviceStatus.online ? (
                    <>
                      <label className="mono" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        Cap (HBAR)
                        <input
                          type="number"
                          min="1"
                          max="4"
                          step="1"
                          value={liveCapitalInput}
                          onChange={(e) => setLiveCapitalInput(e.target.value)}
                          className="input-clean"
                          style={{ width: "62px", padding: "4px 8px" }}
                        />
                      </label>
                      <label className="mono" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        0x16b (s)
                        <input
                          type="number"
                          min="35"
                          max="120"
                          step="5"
                          value={liveHorizonInput}
                          onChange={(e) => setLiveHorizonInput(e.target.value)}
                          className="input-clean"
                          style={{ width: "68px", padding: "4px 8px" }}
                        />
                      </label>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={serviceBusy || Boolean(liveActiveRound)}
                        onClick={handleOpenLiveRound}
                      >
                        {serviceBusy ? "Submitting…" : "Open Live Testnet Round"}
                      </button>
                      <button
                        type="button"
                        className="btn-danger-quiet"
                        disabled={serviceBusy}
                        onClick={handleKillService}
                      >
                        Pull the Plug (Kill :{SERVICE_PORT})
                      </button>
                    </>
                  ) : (
                    <span className="mono">
                      Optional worker cmd: <span className="mono-ink">npm run service</span> (in
                      zoebius/web)
                    </span>
                  )}
                </div>
              </div>

              {serviceNotice ? (
                <div className="inset mono-ink" style={{ marginTop: "12px" }}>
                  {serviceNotice}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="card" style={{ marginTop: "12px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                  marginBottom: "16px",
                }}
              >
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {MOCK_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="btn-ghost"
                      disabled={mockRun.running}
                      onClick={() => handlePresetClick(preset)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={mockRun.running}
                  onClick={() => {
                    setMockState(createInitialMockState());
                    setSelectedMockRoundId(2);
                  }}
                >
                  Reset Lab
                </button>
              </div>

              <div className="control-grid">
                <div className="field">
                  <label className="label">Underwriting agent</label>
                  <select
                    className="input-clean"
                    value={mockForm.agentKey}
                    onChange={(e) => setMockForm((p) => ({ ...p, agentKey: e.target.value }))}
                  >
                    {mockState.agents
                      .filter((a) => !a.pruned)
                      .map((a) => (
                        <option key={a.key} value={a.key}>
                          {a.ensName} (cap {a.maxCapitalHbar}H · {a.score})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="field">
                  <label className="label">
                    Capital requested ({mockForm.capitalHbar} HBAR · bond{" "}
                    {(mockForm.capitalHbar * 0.1).toFixed(2)}H)
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="25"
                    step="1"
                    value={mockForm.capitalHbar}
                    onChange={(e) =>
                      setMockForm((p) => ({ ...p, capitalHbar: Number(e.target.value) }))
                    }
                  />
                </div>

                <div className="field">
                  <label className="label">Stated confidence ({mockForm.confidencePct}%)</label>
                  <input
                    type="range"
                    min="55"
                    max="95"
                    step="1"
                    value={mockForm.confidencePct}
                    onChange={(e) =>
                      setMockForm((p) => ({ ...p, confidencePct: Number(e.target.value) }))
                    }
                  />
                </div>

                <div className="field">
                  <label className="label">
                    Market move ({mockForm.returnPct >= 0 ? "+" : ""}
                    {mockForm.returnPct}%)
                  </label>
                  <input
                    type="range"
                    min="-18"
                    max="18"
                    step="1"
                    value={mockForm.returnPct}
                    onChange={(e) =>
                      setMockForm((p) => ({ ...p, returnPct: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "16px",
                  paddingTop: "14px",
                  borderTop: "1px solid var(--line)",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={mockRun.running}
                    onClick={() => executeMockRound()}
                  >
                    {mockRun.running ? `Simulating (${mockRun.stage})…` : "Run 5-Stage Round"}
                  </button>

                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12.5px",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={mockForm.pullPlug}
                      onChange={(e) =>
                        setMockForm((p) => ({ ...p, pullPlug: e.target.checked }))
                      }
                    />
                    Kill off-chain workers during Hold (prove 0x16b autonomy)
                  </label>
                </div>

                <form
                  onSubmit={handleRegisterMockAgent}
                  style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}
                >
                  <input
                    type="text"
                    placeholder="external-agent.eth"
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    className="input-clean"
                    style={{ width: "168px" }}
                  />
                  <button type="submit" className="btn-ghost">
                    + Register Agent
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>

        <section className="col-wide section-gap">
          <SectionHeader tag="MANDATE.md · VAULT.sol" title="Protocol Flow & Mandate Parameters" />
          <ArchitectureDiagram
            activeStage={isLive ? computedLiveStage : mockRun.stage}
            topicId={LIVE_COORDINATES.topicId}
          />
          <div className="metrics-grid" style={{ marginTop: "12px" }}>
            <div className="inset">
              <div className="label">minBondRatioBps</div>
              <div className="mono-ink" style={{ marginTop: "4px" }}>
                1000 bps (10% first-loss)
              </div>
            </div>
            <div className="inset">
              <div className="label">agentCarryBps</div>
              <div className="mono-ink" style={{ marginTop: "4px" }}>
                2000 bps (20% net profit)
              </div>
            </div>
            <div className="inset">
              <div className="label">confidenceBounds</div>
              <div className="mono-ink" style={{ marginTop: "4px" }}>
                5500 .. 9500 bps (Brier)
              </div>
            </div>
            <div className="inset">
              <div className="label">schedulePrecompile</div>
              <div className="mono-ink" style={{ marginTop: "4px" }}>
                0x16b (HIP-1215 native)
              </div>
            </div>
          </div>
        </section>

        <section className="col-wide section-gap">
          <SectionHeader
            tag="AGENTS.erc8004"
            title="Registered Agent Fleet & Capital Tier Rulers"
          />
          <AgentScoreGrid
            agents={activeData?.agents || []}
            explorerBaseUrl={LIVE_COORDINATES.explorerBaseUrl}
            isLive={isLive}
          />
        </section>

        <section className="col-wide section-gap">
          <SectionHeader
            tag="LEDGER.hcs"
            title="Underwriting Ledger, HCS Consensus Stream & x402 Receipts"
          />
          <LedgerPanel
            rounds={activeRounds}
            hcsMessages={activeData?.hcsMessages || []}
            x402Entries={
              isLive
                ? liveSnap?.x402Entries || []
                : [
                    {
                      sequence: 20,
                      payer: "0.0.11724287",
                      payee: "0.0.11701494",
                      amountHbar: 0.02,
                      txId: "mock-x402-volatility-depth",
                    },
                  ]
            }
            topicId={LIVE_COORDINATES.topicId}
            explorerBaseUrl={LIVE_COORDINATES.explorerBaseUrl}
            isLive={isLive}
            selectedRoundId={inspectedRound?.id ?? null}
            onSelectRound={(id) =>
              isLive ? setSelectedLiveRoundId(id) : setSelectedMockRoundId(id)
            }
          />
        </section>
          </>
        )}

      </main>
    </div>
  );
}
