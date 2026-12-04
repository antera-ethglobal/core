const { wireContainer } = require("../../ports/interfaces");

function createMemoryAuditBus() {
  const messages = [];
  return {
    async publish(entry) {
      const sequence = messages.length + 1;
      const stored = {
        sequence,
        consensusTimestamp: `${Math.floor(Date.now() / 1000)}.${String(sequence).padStart(9, "0")}`,
        txId: `memory-hcs-${sequence}`,
        payload: entry,
      };
      messages.push(stored);
      return stored;
    },
    async readMessages() {
      return [...messages];
    },
  };
}

function createMemoryMarket(initial = {}) {
  let state = {
    hbarUsd: initial.hbarUsd || 0.052,
    tokensPerHbar: initial.tokensPerHbar || 56.6,
    volatilityBps: initial.volatilityBps || 180,
    liquidityDepthHbar: initial.liquidityDepthHbar || 25_000,
    trendSignal: initial.trendSignal || "BULLISH",
  };

  return {
    setMarketState(patch) {
      state = { ...state, ...patch };
    },
    async getSnapshot() {
      const impactFor5 = Number(((5 / state.liquidityDepthHbar) * 10_000).toFixed(2));
      const impactFor12 = Number(((12 / state.liquidityDepthHbar) * 10_000).toFixed(2));
      return {
        ...state,
        slippageCurveBps: {
          size5Hbar: impactFor5,
          size12Hbar: impactFor12,
        },
        observedAt: Date.now(),
      };
    },
    async quoteBuy(hbarAmount) {
      return hbarAmount * state.tokensPerHbar;
    },
    async quoteSell(tokenAmount) {
      return tokenAmount / state.tokensPerHbar;
    },
  };
}

function createMemoryNaming(parentDomain = "alphadesk.eth") {
  const recordsByName = new Map();
  return {
    async registerSubname({ label, ensName, ownerAddress, records }) {
      const fullName = ensName || `${label}.${parentDomain}`;
      const item = {
        ensName: fullName,
        ownerAddress,
        records: { ...records },
        active: true,
        updatedAt: Date.now(),
        txHash: `memory-ens-${recordsByName.size + 1}`,
      };
      recordsByName.set(fullName, item);
      return item;
    },
    async pruneSubname(ensName, reason = "score_below_threshold") {
      const existing = recordsByName.get(ensName);
      if (!existing) return null;
      existing.active = false;
      existing.prunedReason = reason;
      existing.updatedAt = Date.now();
      return { ...existing };
    },
    async resolveSubname(ensName) {
      return recordsByName.get(ensName) || null;
    },
    async listFleet() {
      return Array.from(recordsByName.values());
    },
  };
}

function createMemoryPaywall(feedPriceHbar = 0.02) {
  const entries = [];
  let intelPayload = {
    regime: "TRENDING_UP",
    realizedVolBps: 165,
    orderflowImbalance: 0.42,
    anomalyDetected: false,
  };

  return {
    setIntel(nextIntel) {
      intelPayload = { ...intelPayload, ...nextIntel };
    },
    async purchaseFeed({ buyerAccountId, buyerAddress, feedName }) {
      const receipt = {
        direction: "EXPENSE",
        protocol: "x402",
        payer: buyerAccountId || buyerAddress,
        amountHbar: feedPriceHbar,
        feedName,
        txId: `memory-x402-buy-${entries.length + 1}`,
        timestamp: Date.now(),
      };
      entries.push(receipt);
      return { data: { ...intelPayload }, receipt };
    },
    async recordSale({ buyerAccountId, sellerAccountId, amountHbar, endpoint }) {
      const receipt = {
        direction: "REVENUE",
        protocol: "x402",
        payer: buyerAccountId,
        payee: sellerAccountId,
        amountHbar,
        endpoint,
        txId: `memory-x402-sale-${entries.length + 1}`,
        timestamp: Date.now(),
      };
      entries.push(receipt);
      return receipt;
    },
    async getBooks() {
      const totalRevenueHbar = entries
        .filter((e) => e.direction === "REVENUE")
        .reduce((sum, e) => sum + e.amountHbar, 0);
      const totalExpenseHbar = entries
        .filter((e) => e.direction === "EXPENSE")
        .reduce((sum, e) => sum + e.amountHbar, 0);
      return {
        totalRevenueHbar: Number(totalRevenueHbar.toFixed(4)),
        totalExpenseHbar: Number(totalExpenseHbar.toFixed(4)),
        netMarginHbar: Number((totalRevenueHbar - totalExpenseHbar).toFixed(4)),
        entries: [...entries],
      };
    },
  };
}

function createMemoryVault({ initialPrincipalHbar = 50, pruneThreshold = 320, market } = {}) {
  let vaultPrincipalHbar = initialPrincipalHbar;
  let totalProtectedLossesHbar = 0;
  let totalNetProfitHbar = 0;
  const agents = new Map();
  const rounds = [];

  function maxCapitalForScore(score, pruned) {
    if (pruned || score < pruneThreshold) return 0;
    if (score < 600) return 5;
    if (score < 800) return 12;
    return 25;
  }

  return {
    async registerAgent({ agentAddress, uaid, metadataUri }) {
      const key = agentAddress.toLowerCase();
      const record = {
        address: agentAddress,
        uaid,
        metadataUri,
        score: 500,
        wins: 0,
        losses: 0,
        registered: true,
        pruned: false,
      };
      agents.set(key, record);
      return { ...record, txHash: `memory-reg-${agents.size}` };
    },
    async getAgentStatus(agentAddress) {
      const record = agents.get(agentAddress.toLowerCase());
      if (!record) {
        return { registered: false, pruned: false, score: 0, maxCapitalHbar: 0 };
      }
      return {
        ...record,
        maxCapitalHbar: maxCapitalForScore(record.score, record.pruned),
      };
    },
    async getVaultSummary() {
      return {
        vaultPrincipalHbar: Number(vaultPrincipalHbar.toFixed(6)),
        totalProtectedLossesHbar: Number(totalProtectedLossesHbar.toFixed(6)),
        totalNetProfitHbar: Number(totalNetProfitHbar.toFixed(6)),
        roundCount: rounds.length,
        activeRound: rounds.find((r) => r.open) || null,
        rounds: [...rounds],
        agents: Array.from(agents.values()).map((a) => ({
          ...a,
          maxCapitalHbar: maxCapitalForScore(a.score, a.pruned),
        })),
      };
    },
    async underwrite({ agentAddress, capitalHbar, bondHbar, horizonSec, confidenceBps, thesisHash }) {
      const status = await this.getAgentStatus(agentAddress);
      if (!status.registered || status.pruned || capitalHbar > status.maxCapitalHbar) {
        throw new Error("CapitalExceedsAllowance");
      }
      if (bondHbar * 10_000 < capitalHbar * 1_000) {
        throw new Error("InsufficientFirstLossBond");
      }
      const tokensBought = await market.quoteBuy(capitalHbar);
      vaultPrincipalHbar -= capitalHbar;
      const round = {
        id: rounds.length + 1,
        agent: agentAddress,
        capitalHbar,
        bondHbar,
        tokensBought,
        openedAt: Date.now(),
        deadline: Date.now() + horizonSec * 1000,
        scheduleId: `0.0.schedule.${rounds.length + 1}`,
        confidenceBps,
        thesisHash,
        open: true,
        settled: false,
        openTxHash: `memory-open-${rounds.length + 1}`,
      };
      rounds.push(round);
      return { ...round };
    },
    async settle(roundId, agentProfitShareBps = 2_000) {
      const round = rounds.find((r) => r.id === roundId);
      if (!round || !round.open) {
        throw new Error("RoundNotOpen");
      }
      round.open = false;
      round.settled = true;

      const returnedHbar = await market.quoteSell(round.tokensBought);
      round.capitalReturnedHbar = Number(returnedHbar.toFixed(6));

      let bondSlashedHbar = 0;
      let agentRewardHbar = 0;
      const profitable = returnedHbar > round.capitalHbar;

      if (returnedHbar >= round.capitalHbar) {
        const profit = returnedHbar - round.capitalHbar;
        agentRewardHbar = (profit * agentProfitShareBps) / 10_000;
        const vaultGain = profit - agentRewardHbar;
        vaultPrincipalHbar += round.capitalHbar + vaultGain;
        totalNetProfitHbar += vaultGain;
      } else {
        const loss = round.capitalHbar - returnedHbar;
        bondSlashedHbar = Math.min(loss, round.bondHbar);
        vaultPrincipalHbar += returnedHbar + bondSlashedHbar;
        totalProtectedLossesHbar += bondSlashedHbar;
      }

      const agent = agents.get(round.agent.toLowerCase());
      if (profitable) {
        const gain = Math.floor(45 + (round.confidenceBps * 75) / 10_000);
        agent.score = Math.min(1_000, agent.score + gain);
        agent.wins += 1;
      } else {
        const penalty = Math.floor((round.confidenceBps * round.confidenceBps * 260) / 100_000_000);
        agent.score = Math.max(0, agent.score - penalty);
        agent.losses += 1;
        if (agent.score < pruneThreshold) {
          agent.pruned = true;
        }
      }

      round.bondSlashedHbar = Number(bondSlashedHbar.toFixed(6));
      round.agentRewardHbar = Number(agentRewardHbar.toFixed(6));
      round.newScore = agent.score;
      round.agentPruned = agent.pruned;
      round.settleTxHash = `memory-settle-${round.id}`;
      return { ...round };
    },
  };
}

function createDeterministicModel() {
  return {
    async decideTrade({ agentStyle, market, intel, maxCapitalHbar }) {
      if (agentStyle === "reckless") {
        return {
          shouldEnter: true,
          capitalHbar: maxCapitalHbar,
          confidenceBps: 9_500,
          rationale: `Aggressive max-size entry ignoring anomaly=${intel.anomalyDetected} at vol=${intel.realizedVolBps}bps`,
        };
      }
      if (intel.anomalyDetected || market.volatilityBps > 450) {
        return {
          shouldEnter: false,
          reason: "volatility_or_oracle_anomaly_guard",
        };
      }
      if (agentStyle === "meanrev") {
        const enter = intel.orderflowImbalance < -0.2;
        return enter
          ? {
              shouldEnter: true,
              capitalHbar: Math.min(4, maxCapitalHbar),
              confidenceBps: 7_200,
              rationale: `Mean-reversion dip entry with low pool slippage (${market.slippageCurveBps.size5Hbar}bps)`,
            }
          : { shouldEnter: false, reason: "no_oversold_imbalance" };
      }
      const enter = intel.orderflowImbalance > 0.15;
      return enter
        ? {
            shouldEnter: true,
            capitalHbar: Math.min(5, maxCapitalHbar),
            confidenceBps: 8_200,
            rationale: `Positive orderflow (${intel.orderflowImbalance}) with bounded AMM impact (${market.slippageCurveBps.size5Hbar}bps)`,
          }
        : { shouldEnter: false, reason: "insufficient_momentum" };
    },
  };
}

function createMemoryContainer(opts = {}) {
  const auditBus = createMemoryAuditBus();
  const market = createMemoryMarket(opts.market);
  const naming = createMemoryNaming(opts.parentDomain);
  const paywall = createMemoryPaywall(opts.feedPriceHbar);
  const vault = createMemoryVault({ ...opts.vault, market });
  const model = createDeterministicModel();

  return wireContainer({
    auditBus,
    market,
    vault,
    naming,
    paywall,
    model,
  });
}

module.exports = {
  createMemoryAuditBus,
  createMemoryMarket,
  createMemoryNaming,
  createMemoryPaywall,
  createMemoryVault,
  createDeterministicModel,
  createMemoryContainer,
};
