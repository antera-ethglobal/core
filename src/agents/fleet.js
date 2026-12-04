const { Wallet } = require("ethers");
const { createUnderwrittenAgent } = require("../sdk/zoebius");

function buildStrategy(agentStyle) {
  return async ({ status, market, intel, model }) => {
    const decision = await model.decideTrade({
      agentStyle,
      market,
      intel,
      maxCapitalHbar: status.maxCapitalHbar,
    });
    if (!decision.shouldEnter) {
      return { shouldEnter: false, reason: decision.reason || "abstain", modelSource: decision.source };
    }
    return {
      shouldEnter: true,
      capitalHbar: Math.min(decision.capitalHbar, status.maxCapitalHbar),
      confidenceBps: decision.confidenceBps,
      rationale: decision.rationale,
      modelSource: decision.source,
    };
  };
}

function createDefaultFleet({
  container,
  accounts,
  networkName = "testnet",
  parentDomain = "alphadesk.eth",
}) {
  const specs = [
    {
      name: "QuantPulse",
      label: "quant",
      style: "quant",
      capabilities: ["defi-underwriter", "momentum-slippage-curve"],
      creds: accounts.quant || { id: "0.0.1001", key: Wallet.createRandom().privateKey },
    },
    {
      name: "MeanRevertGuard",
      label: "meanrev",
      style: "meanrev",
      capabilities: ["defi-underwriter", "dip-reversion"],
      creds: accounts.meanrev || { id: "0.0.1002", key: Wallet.createRandom().privateKey },
    },
    {
      name: "ApexDegen",
      label: "reckless",
      style: "reckless",
      capabilities: ["defi-underwriter", "high-beta-yolo"],
      creds: accounts.reckless || { id: "0.0.1003", key: Wallet.createRandom().privateKey },
    },
  ];

  return specs.map((spec) =>
    createUnderwrittenAgent({
      name: spec.name,
      label: spec.label,
      accountId: spec.creds.id,
      privateKey: spec.creds.key,
      networkName,
      parentDomain,
      capabilities: spec.capabilities,
      strategyFn: buildStrategy(spec.style),
      container,
    }),
  );
}

function spawnReplacementAgent({
  generation = 2,
  container,
  creds,
  networkName = "testnet",
  parentDomain = "alphadesk.eth",
}) {
  const account = creds || {
    id: `0.0.${2000 + generation}`,
    key: Wallet.createRandom().privateKey,
  };
  return createUnderwrittenAgent({
    name: `QuantGen${generation}`,
    label: `gen${generation}-quant`,
    accountId: account.id,
    privateKey: account.key,
    networkName,
    parentDomain,
    capabilities: ["defi-underwriter", "calibrated-evolver"],
    strategyFn: buildStrategy("quant"),
    container,
  });
}

module.exports = {
  buildStrategy,
  createDefaultFleet,
  spawnReplacementAgent,
};
