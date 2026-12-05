const assert = require("node:assert/strict");
const path = require("node:path");
const { Wallet } = require("ethers");
const { assertPort } = require("../src/ports/interfaces");
const { canonicalize, signCanonicalPayload, verifyCanonicalEnvelope } = require("../src/sdk/canonical");
const { loadMandateFile } = require("../src/mandate/parser");
const { createUnderwrittenAgent } = require("../src/sdk/zoebius");
const { createMemoryContainer } = require("../src/adapters/memory");

describe("Modular ports, canonical signing, mandate parser, and drop-in SDK", () => {
  it("canonicalizes nested payloads deterministically and verifies ECDSA envelopes", async () => {
    const wallet = Wallet.createRandom();
    const first = canonicalize({ b: 2, a: { y: true, x: 10n } });
    const second = canonicalize({ a: { x: "10", y: true }, b: 2 });
    assert.equal(first, second);

    const envelope = await signCanonicalPayload(wallet.privateKey, {
      action: "UNDERWRITE",
      sizeHbar: 5,
    });
    assert.equal(verifyCanonicalEnvelope(envelope), true);

    const tampered = {
      ...envelope,
      payload: { action: "UNDERWRITE", sizeHbar: 99 },
    };
    assert.equal(verifyCanonicalEnvelope(tampered), false);
  });

  it("rejects incomplete port implementations", () => {
    assert.throws(() => assertPort("MarketPort", { getSnapshot: () => {} }), /missing required method/);
  });

  it("compiles English mandate markdown into deterministic hash and ratios", () => {
    const mandate = loadMandateFile(path.join(__dirname, "..", "mandates", "principal-protected.md"));
    assert.equal(mandate.minBondRatioBps, 1_000);
    assert.equal(mandate.agentProfitShareBps, 2_000);
    assert.equal(mandate.maxSlippageBps, 300);
    assert.equal(mandate.horizonSec, 60);
    assert.equal(mandate.mandateHash.startsWith("0x"), true);
  });

  it("wraps any plain strategy function into a full underwritten agent with ENSIP-28 and x402", async () => {
    const container = createMemoryContainer({ vault: { initialPrincipalHbar: 50 } });
    const mandate = loadMandateFile(path.join(__dirname, "..", "mandates", "principal-protected.md"));
    const wallet = Wallet.createRandom();

    const agent = createUnderwrittenAgent({
      name: "QuantAlpha",
      label: "quant",
      accountId: "0.0.7777",
      privateKey: wallet.privateKey,
      container,
      strategyFn: async ({ status, market }) => ({
        shouldEnter: true,
        capitalHbar: status.maxCapitalHbar,
        confidenceBps: 8_400,
        rationale: `Spot=${market.tokensPerHbar}`,
      }),
    });

    const onboarded = await agent.onboard();
    assert.equal(onboarded.ensName, "quant.alphadesk.eth");

    const resolvedEns = await container.naming.resolveSubname("quant.alphadesk.eth");
    assert.equal(resolvedEns.records["payment.preference"], "hedera:testnet:HBAR");

    const prepared = await agent.evaluateAndPropose(mandate);
    assert.equal(prepared.skipped, false);
    assert.equal(prepared.capitalHbar, 5);
    assert.equal(prepared.bondHbar, 0.5);

    const opened = await agent.executeUnderwrite(prepared, mandate);
    assert.equal(opened.open, true);

    container.market.setMarketState({ tokensPerHbar: 52.0 });
    const settled = await container.vault.settle(opened.id);
    assert.equal(settled.agentRewardHbar > 0, true);

    const books = await container.paywall.getBooks();
    assert.equal(books.entries.length, 1);
  });
});
