const { spawnReplacementAgent } = require("../agents/fleet");

function scoreProposal(proposal, agentScore) {
  return (agentScore * proposal.confidenceBps) / 10_000;
}

function createArenaCoordinator({
  container,
  mandate,
  fleet,
  networkName = "testnet",
  parentDomain = "alphadesk.eth",
  autoRegrow = true,
  replacementCredsResolver,
  onEvent = () => {},
}) {
  const activeFleet = [...fleet];
  let generationCounter = 1;

  function emit(type, detail) {
    const event = {
      type,
      timestamp: Date.now(),
      ...detail,
    };
    onEvent(event);
    return event;
  }

  async function bootstrap() {
    const mandateRecord = await container.auditBus.publish({
      type: "MANDATE_SEALED",
      mandateHash: mandate.mandateHash,
      minBondRatioBps: mandate.minBondRatioBps,
      agentProfitShareBps: mandate.agentProfitShareBps,
      horizonSec: mandate.horizonSec,
    });
    emit("MANDATE_SEALED", { mandate, mandateRecord });

    const onboarded = [];
    for (const agent of activeFleet) {
      const info = await agent.onboard();
      onboarded.push(info);
      emit("AGENT_ONBOARDED", info);
    }
    return { mandateRecord, onboarded };
  }

  async function evaluateAllAgents() {
    const evaluations = [];
    for (const agent of activeFleet) {
      const status = await container.vault.getAgentStatus(agent.address);
      const result = await agent.evaluateAndPropose(mandate);
      evaluations.push({
        agent,
        status,
        result,
      });
      emit("AGENT_EVALUATED", {
        agentName: agent.name,
        ensName: agent.ensName,
        skipped: result.skipped,
        reason: result.reason,
        capitalHbar: result.capitalHbar,
        bondHbar: result.bondHbar,
        confidenceBps: result.confidenceBps,
        rationale: result.rationale,
      });
    }
    return evaluations;
  }

  async function runRound({
    label = "arena-round",
    afterOpenHook,
    awaitAutonomousSettlement,
  } = {}) {
    emit("ROUND_STARTING", { label });
    const evaluations = await evaluateAllAgents();
    const candidates = evaluations.filter((item) => !item.result.skipped);

    if (candidates.length === 0) {
      emit("ROUND_NO_ENTRY", { label });
      return { executed: false, evaluations };
    }

    candidates.sort(
      (a, b) => scoreProposal(b.result, b.status.score) - scoreProposal(a.result, a.status.score),
    );
    const winner = candidates[0];

    emit("PROPOSAL_SELECTED", {
      agentName: winner.agent.name,
      ensName: winner.agent.ensName,
      capitalHbar: winner.result.capitalHbar,
      bondHbar: winner.result.bondHbar,
      confidenceBps: winner.result.confidenceBps,
      thesisHash: winner.result.thesisHash,
    });

    const openedRound = await winner.agent.executeUnderwrite(winner.result, mandate);
    emit("POSITION_OPENED", {
      round: openedRound,
      agentName: winner.agent.name,
      ensName: winner.agent.ensName,
    });

    if (typeof afterOpenHook === "function") {
      await afterOpenHook(openedRound, winner.agent);
    }

    let settledRound;
    if (typeof awaitAutonomousSettlement === "function") {
      settledRound = await awaitAutonomousSettlement(openedRound);
    } else {
      settledRound = await container.vault.settle(openedRound.id, mandate.agentProfitShareBps);
    }

    const updatedStatus = await container.vault.getAgentStatus(winner.agent.address);
    const auditSettle = await container.auditBus.publish({
      type: "ROUND_SETTLED",
      roundId: settledRound.id,
      agent: winner.agent.ensName,
      capitalHbar: settledRound.capitalHbar,
      capitalReturnedHbar: settledRound.capitalReturnedHbar,
      bondSlashedHbar: settledRound.bondSlashedHbar,
      agentRewardHbar: settledRound.agentRewardHbar,
      newScore: updatedStatus.score,
      pruned: updatedStatus.pruned,
    });

    emit("POSITION_SETTLED", {
      round: settledRound,
      agentName: winner.agent.name,
      ensName: winner.agent.ensName,
      updatedStatus,
      auditSettle,
    });

    let prunedReceipt = null;
    let regrownAgentInfo = null;

    if (updatedStatus.pruned) {
      prunedReceipt = await container.naming.pruneSubname(
        winner.agent.ensName,
        `score_${updatedStatus.score}_below_${mandate.pruneThreshold}`,
      );
      emit("AGENT_PRUNED", {
        agentName: winner.agent.name,
        ensName: winner.agent.ensName,
        finalScore: updatedStatus.score,
      });

      if (autoRegrow) {
        generationCounter += 1;
        const replacementCreds = replacementCredsResolver
          ? await replacementCredsResolver(generationCounter)
          : undefined;
        const replacement = spawnReplacementAgent({
          generation: generationCounter,
          container,
          creds: replacementCreds,
          networkName,
          parentDomain,
        });
        activeFleet.push(replacement);
        regrownAgentInfo = await replacement.onboard();
        emit("AGENT_REGROWN", regrownAgentInfo);
      }
    } else if (settledRound.agentRewardHbar > 0 && container.paywall.setLatestAlpha) {
      container.paywall.setLatestAlpha({
        headline: `${winner.agent.ensName} realized positive alpha`,
        agent: winner.agent.ensName,
        uaid: winner.agent.uaid,
        score: updatedStatus.score,
        rationale: winner.result.rationale,
      });
    }

    const vaultSummary = await container.vault.getVaultSummary();
    return {
      executed: true,
      winner: winner.agent,
      proposal: winner.result,
      openedRound,
      settledRound,
      updatedStatus,
      prunedReceipt,
      regrownAgentInfo,
      vaultSummary,
    };
  }

  return {
    getFleet: () => [...activeFleet],
    bootstrap,
    runRound,
  };
}

module.exports = {
  createArenaCoordinator,
};
