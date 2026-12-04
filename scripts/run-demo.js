const path = require("node:path");
const { wireContainer } = require("../src/ports/interfaces");
const { loadMandateFile } = require("../src/mandate/parser");
const { createMemoryAuditBus, createMemoryMarket, createMemoryVault } = require("../src/adapters/memory");
const { createX402PaywallAdapter } = require("../src/adapters/x402/httpPaywall");
const { createEnsFleetAdapter } = require("../src/adapters/ens/ensFleet");
const { createMultiModelAdapter } = require("../src/adapters/llm/multiModel");
const { createDefaultFleet } = require("../src/agents/fleet");
const { createArenaCoordinator } = require("../src/arena/coordinator");

async function main() {
  const mandate = loadMandateFile(path.join(__dirname, "..", "mandates", "principal-protected.md"));
  const auditBus = createMemoryAuditBus();
  const market = createMemoryMarket({ hbarUsd: 0.0525, tokensPerHbar: 56.6, volatilityBps: 180 });
  const vault = createMemoryVault({ initialPrincipalHbar: 50, pruneThreshold: mandate.pruneThreshold, market });
  const naming = createEnsFleetAdapter({ parentDomain: "alphadesk.eth", auditBus });
  const paywall = createX402PaywallAdapter({
    mode: "simulated",
    sellerAccount: { id: "0.0.9001" },
    feedPriceHbar: 0.02,
    alphaPriceHbar: 0.06,
    auditBus,
  });
  const model = createMultiModelAdapter();

  const container = wireContainer({
    auditBus,
    market,
    vault,
    naming,
    paywall,
    model,
  });

  try {
    const fleet = createDefaultFleet({ container, accounts: {} });
    const arena = createArenaCoordinator({
      container,
      mandate,
      fleet,
      autoRegrow: true,
      onEvent: (evt) => {
        console.log(`[${evt.type}]`, evt.ensName || evt.label || "");
      },
    });

    await arena.bootstrap();

    paywall.setIntel({
      regime: "ORACLE_SPIKE",
      realizedVolBps: 500,
      orderflowImbalance: -0.05,
      anomalyDetected: true,
    });

    const r1 = await arena.runRound({
      label: "Round-1-Adverse-Shock",
      afterOpenHook: async () => {
        market.setMarketState({ tokensPerHbar: 60.5 });
      },
    });

    console.log("Round 1 Summary:", {
      agent: r1.winner.ensName,
      bondSlashedHbar: r1.settledRound.bondSlashedHbar,
      vaultPrincipalHbar: r1.vaultSummary.vaultPrincipalHbar,
      pruned: r1.updatedStatus.pruned,
      spawnedReplacement: r1.regrownAgentInfo?.ensName,
    });

    market.setMarketState({ tokensPerHbar: 56.6, volatilityBps: 130 });
    paywall.setIntel({
      regime: "CLEAN_UPTREND",
      realizedVolBps: 120,
      orderflowImbalance: 0.44,
      anomalyDetected: false,
    });

    const r2 = await arena.runRound({
      label: "Round-2-Disciplined-Gain",
      afterOpenHook: async () => {
        market.setMarketState({ tokensPerHbar: 52.2 });
      },
    });

    await paywall.recordSale({
      buyerAccountId: "0.0.counterparty",
      sellerAccountId: r2.winner.accountId,
      amountHbar: 0.06,
      endpoint: "/alpha/latest",
    });

    console.log("Round 2 Summary:", {
      agent: r2.winner.ensName,
      agentRewardHbar: r2.settledRound.agentRewardHbar,
      vaultPrincipalHbar: r2.vaultSummary.vaultPrincipalHbar,
      upgradedAllowanceHbar: r2.updatedStatus.maxCapitalHbar,
      x402Books: await paywall.getBooks(),
    });
  } finally {
    await paywall.stopServer();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
