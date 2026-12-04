const { Wallet } = require("ethers");

function createEvmVaultAdapter({
  networkConfig,
  provider,
  ownerSigner,
  vaultContract,
  registryContract,
}) {
  const unit = 10n ** BigInt(networkConfig.nativeDecimals);
  const weibarsPerUnit = networkConfig.weibarsPerUnit;
  const explorer = networkConfig.explorerUrl;

  function toUnits(hbarAmount) {
    return BigInt(Math.round(Number(hbarAmount) * Number(unit)));
  }

  function fromUnits(rawUnits) {
    return Number(rawUnits) / Number(unit);
  }

  async function registerAgent({ agentAddress, uaid, metadataUri }) {
    const existing = await registryContract.getAgent(agentAddress);
    if (existing.registered) {
      return {
        address: agentAddress,
        uaid: existing.uaid,
        metadataUri: existing.metadataUri,
        score: Number(existing.score),
        alreadyRegistered: true,
      };
    }
    const tx = await registryContract
      .connect(ownerSigner)
      .registerAgent(agentAddress, uaid, metadataUri, { gasLimit: 600_000 });
    const receipt = await tx.wait();
    return {
      address: agentAddress,
      uaid,
      metadataUri,
      txHash: receipt.hash,
      explorerLink: `${explorer}/transaction/${receipt.hash}`,
    };
  }

  async function getAgentStatus(agentAddress) {
    const [profile, maxCapRaw] = await Promise.all([
      registryContract.getAgent(agentAddress),
      registryContract.maxCapitalFor(agentAddress, unit),
    ]);
    return {
      address: agentAddress,
      uaid: profile.uaid,
      metadataUri: profile.metadataUri,
      score: Number(profile.score),
      wins: Number(profile.wins),
      losses: Number(profile.losses),
      registered: profile.registered,
      pruned: profile.pruned,
      maxCapitalHbar: fromUnits(maxCapRaw),
    };
  }

  async function formatRound(roundId) {
    const r = await vaultContract.getRound(roundId);
    return {
      id: Number(r.id),
      agent: r.agent,
      capitalHbar: fromUnits(r.capitalAllocated),
      bondHbar: fromUnits(r.bondLocked),
      tokensBoughtRaw: r.tokensBought.toString(),
      openedAt: Number(r.openedAt) * 1000,
      deadline: Number(r.deadline) * 1000,
      scheduledSecond: Number(r.scheduledSecond),
      scheduleAddress: r.scheduleAddress,
      scheduleExplorerLink: `${explorer}/address/${r.scheduleAddress}`,
      confidenceBps: Number(r.confidenceBps),
      thesisHash: r.thesisHash,
      open: r.open,
      settled: r.settled,
      capitalReturnedHbar: fromUnits(r.capitalReturned),
      bondSlashedHbar: fromUnits(r.bondSlashed),
      agentRewardHbar: fromUnits(r.agentReward),
    };
  }

  async function getVaultSummary() {
    const [principalRaw, protectedRaw, profitRaw, totalRoundsRaw, activeIdRaw, allAgentAddresses] =
      await Promise.all([
        vaultContract.vaultPrincipal(),
        vaultContract.totalProtectedLosses(),
        vaultContract.totalNetProfit(),
        vaultContract.roundCount(),
        vaultContract.activeRoundId(),
        registryContract.getAllAgents(),
      ]);

    const totalRounds = Number(totalRoundsRaw);
    const roundPromises = [];
    for (let i = 1; i <= totalRounds; i++) {
      roundPromises.push(formatRound(i));
    }
    const [rounds, agents] = await Promise.all([
      Promise.all(roundPromises),
      Promise.all(allAgentAddresses.map((addr) => getAgentStatus(addr))),
    ]);

    const activeId = Number(activeIdRaw);
    return {
      vaultAddress: await vaultContract.getAddress(),
      vaultExplorerLink: `${explorer}/contract/${await vaultContract.getAddress()}`,
      vaultPrincipalHbar: fromUnits(principalRaw),
      totalProtectedLossesHbar: fromUnits(protectedRaw),
      totalNetProfitHbar: fromUnits(profitRaw),
      roundCount: totalRounds,
      activeRound: activeId > 0 ? rounds.find((item) => item.id === activeId) || null : null,
      rounds,
      agents,
    };
  }

  async function underwrite({
    privateKey,
    capitalHbar,
    bondHbar,
    horizonSec,
    confidenceBps,
    thesisHash,
    slippageBps = 300,
  }) {
    const agentSigner = new Wallet(privateKey, provider);
    const capitalRaw = toUnits(capitalHbar);
    const bondRaw = toUnits(bondHbar);
    const quotedTokens = await vaultContract.quoteBuy(capitalRaw);
    const minTokensOut = (quotedTokens * BigInt(10_000 - slippageBps)) / 10_000n;

    const tx = await vaultContract.connect(agentSigner).underwritePosition(
      capitalRaw,
      minTokensOut,
      horizonSec,
      confidenceBps,
      thesisHash,
      {
        value: bondRaw * weibarsPerUnit,
        gasLimit: 4_200_000,
      },
    );
    const receipt = await tx.wait();
    const roundCount = Number(await vaultContract.roundCount());
    const round = await formatRound(roundCount);
    return {
      ...round,
      openTxHash: receipt.hash,
      openExplorerLink: `${explorer}/transaction/${receipt.hash}`,
    };
  }

  async function settle(roundId) {
    const roundBefore = await formatRound(roundId);
    if (roundBefore.settled) {
      return roundBefore;
    }
    const tx = await vaultContract.connect(ownerSigner).settlePosition(roundId, { gasLimit: 3_500_000 });
    const receipt = await tx.wait();
    const settled = await formatRound(roundId);
    return {
      ...settled,
      settleTxHash: receipt.hash,
      settleExplorerLink: `${explorer}/transaction/${receipt.hash}`,
    };
  }

  return {
    registerAgent,
    getAgentStatus,
    getVaultSummary,
    underwrite,
    settle,
    formatRound,
  };
}

module.exports = {
  createEvmVaultAdapter,
};
