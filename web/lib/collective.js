export const COLLECTIVE_RULES = {
  tradeThreshold: 0.55,
  sizeCap: 0.5,
  firstLossRatio: 0.2,
  agentCarry: 0.2,
  learningRate: 0.5,
  minReputation: 0.2,
  maxReputation: 3,
};

const AGENTS = [
  { id: "llm", name: "llm.zoebius.eth", role: "Buys an x402 data feed and asks an LLM", stakeHbar: 1.2 },
  { id: "trend", name: "trend.zoebius.eth", role: "Follows the recent direction", stakeHbar: 1.0 },
  { id: "meanrev", name: "meanrev.zoebius.eth", role: "Bets on a pullback", stakeHbar: 0.8 },
  { id: "vol", name: "vol.zoebius.eth", role: "Stays near 50% when the market is noisy", stakeHbar: 0.6 },
  { id: "echo", name: "echo.zoebius.eth", role: "Copies the last consensus, louder", stakeHbar: 0.9 },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function nextRandom(seed) {
  let t = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(t ^ (t >>> 15), 1 | t);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return { seed: t, value: ((x ^ (x >>> 14)) >>> 0) / 4294967296 };
}

function drawMany(seed, count) {
  const values = [];
  let s = seed;
  for (let i = 0; i < count; i += 1) {
    const r = nextRandom(s);
    s = r.seed;
    values.push(r.value);
  }
  return { seed: s, values };
}

const FORECASTERS = {
  llm: (q, n) => q + (n - 0.5) * 0.14,
  trend: (q, n) => 0.5 + (q - 0.5) * 0.55 + (n - 0.5) * 0.16,
  meanrev: (q, n) => 0.5 - (q - 0.5) * 0.35 + (n - 0.5) * 0.16,
  vol: (q, n) => 0.5 + (n - 0.5) * 0.08,
  echo: (q, n, prev) => 0.5 + (prev - 0.5) * 2.6,
};

export function createCollectiveState(seed = 11) {
  return {
    seed,
    marketSeed: seed,
    round: 0,
    vaultHbar: 50,
    vaultPnlHbar: 0,
    coveredByBondsHbar: 0,
    paidToAgentsHbar: 0,
    prevConsensus: 0.5,
    agents: AGENTS.map((a) => ({ ...a, reputation: 1, balanceHbar: 5, netHbar: 0, forecast: null, active: true })),
    history: [],
  };
}

function forecastAll(state, q, noise) {
  const { firstLossRatio } = COLLECTIVE_RULES;
  return state.agents.map((a, i) => ({
    ...a,
    active: a.balanceHbar >= a.stakeHbar * (1 + firstLossRatio),
    forecast: clamp(FORECASTERS[a.id](q, noise[i], state.prevConsensus), 0.1, 0.9),
  }));
}

function decide(agents, vaultHbar) {
  const { tradeThreshold, sizeCap } = COLLECTIVE_RULES;
  const voters = agents.filter((a) => a.active);
  const weight = voters.reduce((s, a) => s + a.stakeHbar * a.reputation, 0);
  const consensus = weight > 0 ? voters.reduce((s, a) => s + a.stakeHbar * a.reputation * a.forecast, 0) / weight : 0.5;
  const trade = consensus > tradeThreshold;
  const sizeHbar = trade ? vaultHbar * Math.min(sizeCap, (consensus - 0.5) * 2) * 0.5 : 0;
  const weightPct = new Map(voters.map((a) => [a.id, weight > 0 ? (a.stakeHbar * a.reputation * 100) / weight : 0]));
  return { consensus, trade, sizeHbar, weightPct };
}

function score(agents, outcome) {
  const voters = agents.filter((a) => a.active);
  const stake = voters.reduce((s, a) => s + a.stakeHbar, 0);
  const withScore = agents.map((a) => ({ ...a, brier: a.active ? 1 - (a.forecast - outcome) ** 2 : null }));
  const average = stake > 0 ? withScore.filter((a) => a.active).reduce((s, a) => s + a.stakeHbar * a.brier, 0) / stake : 0;
  return { agents: withScore, average, stake };
}

function settleVault(pnlHbar, activeStake) {
  const { firstLossRatio, agentCarry } = COLLECTIVE_RULES;
  if (pnlHbar < 0) {
    const covered = Math.min(-pnlHbar, activeStake * firstLossRatio);
    return { covered, carry: 0, vaultDelta: pnlHbar + covered };
  }
  const carry = pnlHbar * agentCarry;
  return { covered: 0, carry, vaultDelta: pnlHbar - carry };
}

function payAgents(agents, average, stake, covered, carry) {
  const { learningRate, minReputation, maxReputation } = COLLECTIVE_RULES;
  return agents.map((a) => {
    if (!a.active) return { ...a, lambertHbar: 0, vaultShareHbar: 0, roundHbar: 0 };
    const share = a.stakeHbar / stake;
    const lambertHbar = a.stakeHbar * (a.brier - average);
    const vaultShareHbar = share * (carry - covered);
    const roundHbar = lambertHbar + vaultShareHbar;
    return {
      ...a,
      lambertHbar,
      vaultShareHbar,
      roundHbar,
      balanceHbar: a.balanceHbar + roundHbar,
      netHbar: a.netHbar + roundHbar,
      reputation: clamp(a.reputation * (1 + learningRate * (a.brier - average)), minReputation, maxReputation),
    };
  });
}

export function runCollectiveRound(state) {
  const draw = drawMany(state.seed, 3 + state.agents.length);
  const [qRaw, outcomeRaw, moveRaw, ...noise] = draw.values;
  const chanceUp = clamp(0.5 + (qRaw - 0.5) * 0.6, 0.15, 0.85);
  const outcome = outcomeRaw < chanceUp ? 1 : 0;
  const movePct = (2 + moveRaw * 7) * (outcome ? 1 : -1);

  const forecasted = forecastAll(state, chanceUp, noise);
  const decision = decide(forecasted, state.vaultHbar);
  const pnlHbar = decision.sizeHbar * (movePct / 100);
  const scored = score(forecasted, outcome);
  const vault = settleVault(pnlHbar, scored.stake);
  const agents = payAgents(scored.agents, scored.average, scored.stake, vault.covered, vault.carry);

  const entry = {
    round: state.round + 1,
    chanceUp,
    outcome,
    movePct,
    consensus: decision.consensus,
    action: decision.trade ? "BUY" : "PASS",
    sizeHbar: decision.sizeHbar,
    pnlHbar,
    coveredHbar: vault.covered,
    carryHbar: vault.carry,
    vaultDeltaHbar: vault.vaultDelta,
    agents: agents.map((a) => ({
      id: a.id,
      active: a.active,
      forecast: a.forecast,
      brier: a.brier,
      weightPct: decision.weightPct.get(a.id) || 0,
      roundHbar: a.roundHbar,
    })),
  };

  return {
    ...state,
    seed: draw.seed,
    round: entry.round,
    vaultHbar: state.vaultHbar + vault.vaultDelta,
    vaultPnlHbar: state.vaultPnlHbar + vault.vaultDelta,
    coveredByBondsHbar: state.coveredByBondsHbar + vault.covered,
    paidToAgentsHbar: state.paidToAgentsHbar + vault.carry,
    prevConsensus: decision.consensus,
    agents,
    history: [entry, ...state.history],
  };
}

export function runCollectiveRounds(state, count) {
  let next = state;
  for (let i = 0; i < count; i += 1) next = runCollectiveRound(next);
  return next;
}
