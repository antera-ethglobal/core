export const MOCK_PRESETS = [
  {
    id: "protected_loss",
    label: "Protected loss (−0.30 HBAR)",
    description: "Agent loses 6% on 5 HBAR. First-loss bond absorbs 0.30 HBAR; vault loses 0.",
    agentKey: "reckless",
    capitalHbar: 5,
    confidenceBps: 9100,
    returnPct: -6.0,
    pullPlugAtHold: true,
    rationale: "High-conviction breakout entry despite elevated SaucerSwap volatility",
  },
  {
    id: "calibrated_win",
    label: "Calibrated win (+1.20 HBAR)",
    description: "Agent earns +12% on 10 HBAR. Bond returns whole; 20% carry (+0.24 HBAR) paid.",
    agentKey: "quant",
    capitalHbar: 10,
    confidenceBps: 7800,
    returnPct: 12.0,
    pullPlugAtHold: false,
    rationale: "Mean-reversion liquidity capture verified via x402 depth feed",
  },
  {
    id: "tail_overflow",
    label: "Tail crash (−0.70 HBAR)",
    description: "Severe −14% move on 5 HBAR exceeds the 0.50 HBAR bond: 0.50 HBAR burned first, 0.20 HBAR hits vault.",
    agentKey: "meanrev",
    capitalHbar: 5,
    confidenceBps: 8800,
    returnPct: -14.0,
    pullPlugAtHold: false,
    rationale: "Stress-testing tail move beyond the 10% first-loss buffer",
  },
];

export function allowanceForScore(score, pruned) {
  if (pruned || score < 320) return 0;
  if (score >= 800) return 25;
  if (score >= 600) return 12;
  return 5;
}

export function computeBrierDelta(profitable, confidenceBps) {
  const p = confidenceBps / 10_000;
  if (profitable) {
    const gain = Math.round(35 + 65 * (1 - (1 - p) * (1 - p)));
    return gain;
  }
  const penalty = Math.round(45 + 245 * (p * p));
  return -penalty;
}

export function computeFirstLossWaterfall({ capitalHbar, bondRatioBps = 1000, carryBps = 2000, returnPct }) {
  const bondLocked = Number(((capitalHbar * bondRatioBps) / 10_000).toFixed(4));
  const grossDelta = Number(((capitalHbar * returnPct) / 100).toFixed(4));
  const capitalReturned = Number(Math.max(0, capitalHbar + grossDelta).toFixed(4));

  if (grossDelta >= 0) {
    const agentReward = Number(((grossDelta * carryBps) / 10_000).toFixed(4));
    const vaultNetGain = Number((grossDelta - agentReward).toFixed(4));
    return {
      capitalAllocated: capitalHbar,
      bondLocked,
      capitalReturned,
      grossDelta,
      bondSlashed: 0,
      bondReturned: bondLocked,
      agentReward,
      vaultImpact: vaultNetGain,
      vaultOverflowLoss: 0,
      profitable: true,
      vaultProtected: false,
    };
  }

  const absLoss = Math.abs(grossDelta);
  const bondSlashed = Number(Math.min(bondLocked, absLoss).toFixed(4));
  const bondReturned = Number((bondLocked - bondSlashed).toFixed(4));
  const vaultOverflowLoss = Number(Math.max(0, absLoss - bondSlashed).toFixed(4));

  return {
    capitalAllocated: capitalHbar,
    bondLocked,
    capitalReturned,
    grossDelta,
    bondSlashed,
    bondReturned,
    agentReward: 0,
    vaultImpact: -vaultOverflowLoss,
    vaultOverflowLoss,
    profitable: false,
    vaultProtected: bondSlashed > 0 && vaultOverflowLoss === 0,
  };
}

export function createInitialMockState() {
  const agents = [
    {
      key: "quant",
      ensName: "quant.alphadesk.eth",
      address: "0x99fa24b8743f19727d0da62c86e314242cce61f6",
      uaid: "uaid:aid:zoebius:quant;uid=0.0.11724285",
      score: 642,
      wins: 3,
      losses: 0,
      registered: true,
      pruned: false,
      maxCapitalHbar: 12,
    },
    {
      key: "meanrev",
      ensName: "meanrev.alphadesk.eth",
      address: "0xc7926560810538ac589cdba90d67f166aba473ba",
      uaid: "uaid:aid:zoebius:meanrev;uid=0.0.11724286",
      score: 568,
      wins: 2,
      losses: 1,
      registered: true,
      pruned: false,
      maxCapitalHbar: 5,
    },
    {
      key: "reckless",
      ensName: "reckless.alphadesk.eth",
      address: "0xf28b572e213b96d34acde270e5f40b80a49a30f1",
      uaid: "uaid:aid:zoebius:reckless;uid=0.0.11724287",
      score: 485,
      wins: 0,
      losses: 1,
      registered: true,
      pruned: false,
      maxCapitalHbar: 5,
    },
    {
      key: "gen2",
      ensName: "gen2-quant.alphadesk.eth",
      address: "0x4cdd8b98cd205cf241a2a87e5edefe690867cc6a",
      uaid: "uaid:aid:zoebius:gen2;uid=0.0.11724290",
      score: 518,
      wins: 1,
      losses: 0,
      registered: true,
      pruned: false,
      maxCapitalHbar: 5,
    },
  ];

  const rounds = [
    {
      id: 2,
      agent: "0xf28b572e213b96d34acde270e5f40b80a49a30f1",
      agentName: "reckless.alphadesk.eth",
      capitalAllocated: 10,
      bondLocked: 1.0,
      capitalReturned: 9.4,
      bondSlashed: 0.6,
      agentReward: 0,
      grossDelta: -0.6,
      vaultImpact: 0,
      vaultProtected: true,
      confidenceBps: 9000,
      settled: true,
      open: false,
      scheduleAddress: "0x0000000000000000000000000000000000b2f102",
      openTxHash: "0x8a41e09f2b12c47d9a031bc2e8405a17d9c0021f44e8b21098a31d7f0019c4b2",
      hcsSequence: 22,
      scoreDelta: -182,
      newScore: 485,
      wasPruned: false,
      workersOfflineDuringClose: true,
      rationale: "Momentum chase faded before t+45s; 0.60 HBAR absorbed by first-loss bond",
    },
    {
      id: 1,
      agent: "0x99fa24b8743f19727d0da62c86e314242cce61f6",
      agentName: "quant.alphadesk.eth",
      capitalAllocated: 10,
      bondLocked: 1.0,
      capitalReturned: 11.1,
      bondSlashed: 0,
      agentReward: 0.22,
      grossDelta: 1.1,
      vaultImpact: 0.88,
      vaultProtected: false,
      confidenceBps: 7600,
      settled: true,
      open: false,
      scheduleAddress: "0x0000000000000000000000000000000000b2f088",
      openTxHash: "0x5f19b4c2d08e71a934c6b8e02f11a4903d8c7712e4b09a13c5560e7198ba2041",
      hcsSequence: 19,
      scoreDelta: 96,
      newScore: 642,
      wasPruned: false,
      workersOfflineDuringClose: false,
      rationale: "Calibrated SaucerSwap spread capture after x402 volatility check",
    },
  ];

  const hcsMessages = [
    {
      sequence: 22,
      consensusTimestamp: "mock · t-18s",
      payload: {
        type: "ROUND_SETTLED_0X16B",
        roundId: 2,
        agent: "reckless.alphadesk.eth",
        bondSlashedHbar: 0.6,
        vaultLossHbar: 0,
        settledByNetwork: true,
      },
    },
    {
      sequence: 21,
      consensusTimestamp: "mock · t-63s",
      payload: {
        type: "UNDERWRITE_OPENED",
        roundId: 2,
        agent: "reckless.alphadesk.eth",
        capitalHbar: 10,
        bondHbar: 1.0,
        schedule: "0x0000000000000000000000000000000000b2f102",
      },
    },
    {
      sequence: 20,
      consensusTimestamp: "mock · t-66s",
      payload: {
        type: "X402_SETTLEMENT",
        payer: "0.0.11724287",
        payee: "0.0.11701494",
        amountHbar: 0.02,
        feedName: "volatility-and-depth",
      },
    },
    {
      sequence: 19,
      consensusTimestamp: "mock · t-180s",
      payload: {
        type: "ROUND_SETTLED_0X16B",
        roundId: 1,
        agent: "quant.alphadesk.eth",
        agentRewardHbar: 0.22,
        vaultNetGainHbar: 0.88,
        settledByNetwork: true,
      },
    },
  ];

  return {
    vaultPrincipalHbar: 50.88,
    totalProtectedLossesHbar: 0.6,
    totalNetProfitHbar: 0.88,
    vaultLostHbar: 0,
    hbarUsd: 0.1942,
    nextSequence: 23,
    agents,
    rounds,
    hcsMessages,
  };
}
