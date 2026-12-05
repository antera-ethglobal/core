const assert = require("node:assert/strict");
const { assertPort } = require("../src/ports/interfaces");
const { createX402PaywallAdapter } = require("../src/adapters/x402/httpPaywall");
const { createEnsFleetAdapter } = require("../src/adapters/ens/ensFleet");
const { createMultiModelAdapter } = require("../src/adapters/llm/multiModel");
const { createMemoryAuditBus } = require("../src/adapters/memory");

describe("Modular 3rd-party adapters (x402 HTTP server, ENSv2 fleet, MultiModel LLM)", () => {
  it("runs a real HTTP 402 challenge-response flow and tracks revenue/expense books", async () => {
    const auditBus = createMemoryAuditBus();
    const paywall = assertPort(
      "PaywallPort",
      createX402PaywallAdapter({
        mode: "simulated",
        sellerAccount: { id: "0.0.9999" },
        feedPriceHbar: 0.03,
        auditBus,
      }),
    );

    try {
      const host = await paywall.startServer(0);
      const unpaid = await fetch(`${host}/intel/volatility-and-depth`);
      assert.equal(unpaid.status, 402);
      assert.equal(Boolean(unpaid.headers.get("x-payment-required")), true);

      const bought = await paywall.purchaseFeed({
        buyerAccountId: "0.0.1111",
        feedName: "volatility-and-depth",
      });
      assert.equal(bought.data.regime, "BULLISH_IMPULSE");
      assert.equal(bought.receipt.amountHbar, 0.03);

      await paywall.recordSale({
        buyerAccountId: "0.0.2222",
        sellerAccountId: "0.0.1111",
        amountHbar: 0.08,
        endpoint: "/alpha/latest",
      });

      const books = await paywall.getBooks();
      assert.equal(books.totalExpenseHbar, 0.03);
      assert.equal(books.totalRevenueHbar, 0.08);
      assert.equal(books.netMarginHbar, 0.05);
    } finally {
      await paywall.stopServer();
    }
  });

  it("manages ENSv2 subnames with ENSIP-25/26/28/31 records and evolutionary pruning", async () => {
    const auditBus = createMemoryAuditBus();
    const ens = assertPort("NamingPort", createEnsFleetAdapter({ parentDomain: "alphadesk.eth", auditBus }));

    await ens.registerSubname({
      label: "reckless",
      ownerAddress: "0x0000000000000000000000000000000000000002",
      records: {
        "agent.registry": "erc8004:uaid:aid:hedera:testnet:0.0.2002",
        "agent.capabilities": "defi-underwriter",
        "agent.hedera.account": "0.0.2002",
        "payment.preference": "hedera:testnet:HBAR",
      },
    });

    const active = await ens.resolveSubname("reckless.alphadesk.eth");
    assert.equal(active.active, true);

    await ens.pruneSubname("reckless.alphadesk.eth", "slashed_below_320");
    const pruned = await ens.resolveSubname("reckless.alphadesk.eth");
    assert.equal(pruned.active, false);
    assert.equal(pruned.records["agent.status"], "PRUNED");

    const logs = await auditBus.readMessages();
    assert.equal(logs.length, 2);
    assert.equal(ens.mode, "offchain-simulated");
    assert.equal(active.mode, "offchain-simulated");
    assert.equal(JSON.stringify(logs).includes("offchain-simulated"), true);
  });

  it("parses structured JSON from LLM provider or falls back deterministically", async () => {
    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                shouldEnter: true,
                capitalHbar: 4.5,
                confidenceBps: 8_100,
                rationale: "Strong liquidity depth and clean oracle heartbeat",
              }),
            },
          },
        ],
      }),
    });

    const model = assertPort(
      "ModelPort",
      createMultiModelAdapter({
        env: { OPENAI_API_KEY: "test-key" },
        fetchImpl: mockFetch,
      }),
    );

    const decision = await model.decideTrade({
      agentStyle: "quant",
      maxCapitalHbar: 5,
      market: { tokensPerHbar: 56.6, slippageCurveBps: { size5Hbar: 12 } },
      intel: { orderflowImbalance: 0.4, anomalyDetected: false },
    });
    assert.equal(decision.shouldEnter, true);
    assert.equal(decision.capitalHbar, 4.5);
    assert.equal(decision.confidenceBps, 8_100);
    assert.equal(decision.source, "openai");

    const offline = createMultiModelAdapter({ env: {}, fetchImpl: mockFetch });
    const fallbackDecision = await offline.decideTrade({
      agentStyle: "quant",
      maxCapitalHbar: 5,
      market: { tokensPerHbar: 56.6, slippageCurveBps: { size5Hbar: 12 }, volatilityBps: 100 },
      intel: { orderflowImbalance: 0.4, anomalyDetected: false, realizedVolBps: 100 },
    });
    assert.equal(fallbackDecision.source, "deterministic");
  });
});
