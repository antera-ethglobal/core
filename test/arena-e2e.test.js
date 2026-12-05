const assert = require("node:assert/strict");
const path = require("node:path");
const { loadMandateFile } = require("../src/mandate/parser");
const { createMemoryContainer } = require("../src/adapters/memory");
const { createDefaultFleet } = require("../src/agents/fleet");
const { createArenaCoordinator } = require("../src/arena/coordinator");

describe("End-to-end First-Loss Arena and Darwinian Fleet Evolution", () => {
  it("protects 100% of vault principal on reckless loss, prunes loser, spawns gen2, and compounds winning round", async () => {
    const events = [];
    const container = createMemoryContainer({
      vault: { initialPrincipalHbar: 50, pruneThreshold: 320 },
      market: { tokensPerHbar: 56.0, volatilityBps: 220 },
    });
    const mandate = loadMandateFile(path.join(__dirname, "..", "mandates", "principal-protected.md"));
    const fleet = createDefaultFleet({ container, accounts: {} });

    const arena = createArenaCoordinator({
      container,
      mandate,
      fleet,
      autoRegrow: true,
      onEvent: (e) => events.push(e.type),
    });

    await arena.bootstrap();
    assert.equal((await container.naming.listFleet()).length, 3);

    container.paywall.setIntel({
      regime: "VOLATILITY_SPIKE",
      realizedVolBps: 490,
      orderflowImbalance: -0.05,
      anomalyDetected: true,
    });

    const round1 = await arena.runRound({
      label: "round-1-adverse-shock",
      afterOpenHook: async () => {
        container.market.setMarketState({ tokensPerHbar: 60.0 });
      },
    });

    assert.equal(round1.executed, true);
    assert.equal(round1.winner.ensName, "reckless.alphadesk.eth");
    assert.equal(round1.settledRound.bondSlashedHbar > 0, true);
    assert.equal(round1.vaultSummary.vaultPrincipalHbar, 50);
    assert.equal(round1.updatedStatus.pruned, true);
    assert.equal(round1.regrownAgentInfo.ensName, "gen2-quant.alphadesk.eth");

    const recklessSubname = await container.naming.resolveSubname("reckless.alphadesk.eth");
    assert.equal(recklessSubname.active, false);

    container.market.setMarketState({ tokensPerHbar: 56.0, volatilityBps: 140 });
    container.paywall.setIntel({
      regime: "CLEAN_UPTREND",
      realizedVolBps: 130,
      orderflowImbalance: 0.45,
      anomalyDetected: false,
    });

    const round2 = await arena.runRound({
      label: "round-2-disciplined-gain",
      afterOpenHook: async () => {
        container.market.setMarketState({ tokensPerHbar: 52.0 });
      },
    });

    assert.equal(round2.executed, true);
    assert.notEqual(round2.winner.ensName, "reckless.alphadesk.eth");
    assert.equal(round2.settledRound.agentRewardHbar > 0, true);
    assert.equal(round2.vaultSummary.vaultPrincipalHbar > 50, true);
    assert.equal(round2.updatedStatus.maxCapitalHbar, 12);

    assert.equal(events.includes("AGENT_PRUNED"), true);
    assert.equal(events.includes("AGENT_REGROWN"), true);
  });
});
