const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const { TransferTransaction, TransactionId, AccountId, Hbar, PrivateKey, Timestamp, TokenId } = require("@hiero-ledger/sdk");
const x402 = require("../src/adapters/x402/hederaExact");
const { createQuotePaywall } = require("../src/adapters/x402/quotePaywall");
const { createPaidQuote, paidForecaster, paidQuoteFromEnv } = require("../src/rounds/paidQuote");
const { createAgent } = require("../src/rounds/agent");
const { createBasis } = require("../src/rounds/basis");
const { serviceContext, HBAR_ON_HEDERA_TESTNET, X402_ENDPOINT_KEY, PAYMENT_KEY } = require("../src/rounds/names");

const NETWORK = "hedera:testnet";
const SELLER = "0.0.9000";
const BUYER = "0.0.7001";
const STRANGER = "0.0.6666";
const SELLER_ADDRESS = "0x00000000000000000000000000000000000000A1";
const SELLER_NAME = "data.antera.eth";
const NOW = 1_796_500_000;
const PRICE_HBAR = 0.01;

const buyerKey = PrivateKey.generateECDSA();
const sellerKey = PrivateKey.generateECDSA();
const strangerKey = PrivateKey.generateECDSA();
const payer = { id: BUYER, key: buyerKey.toStringRaw() };
const candles = Array.from({ length: 28 }, (_, i) => ({ t: NOW - 1620 + i * 60, close: 0.0456 + i * 0.00001 }));
const prints = [1200, 800, 400].map((ago, i) => ({ t: NOW - ago, price: 0.0455 + i * 0.0001 }));

function setup({ priceHbar = PRICE_HBAR, quote } = {}) {
  const clock = { now: NOW };
  const submitted = [];
  const mirror = {
    nowSec: async () => clock.now,
    publicKeyOf: async (id) => ({ [BUYER]: buyerKey.publicKey, [STRANGER]: strangerKey.publicKey })[id] || null,
    evmAddressOf: async (id) => (id === SELLER ? SELLER_ADDRESS : "0x00000000000000000000000000000000000000ff"),
  };
  const requirements = x402.requirementsFor({ network: NETWORK, payTo: SELLER, feePayer: SELLER, priceHbar });
  const ledger = x402.createHederaLedger({
    networkConfig: { name: "testnet" },
    feePayer: { id: SELLER, key: sellerKey.toStringRaw() },
    mirror,
    submit: async (tx) => {
      submitted.push(tx);
      return tx.transactionId.toString();
    },
  });
  const paywall = createQuotePaywall({ requirements, ledger, quote: quote || (async () => ({ source: "test", candles })), description: "test quote" });
  return { clock, submitted, mirror, requirements, paywall };
}

const quoteUrl = `/quote?from=${NOW - 1500}&to=${NOW}`;
const headerOf = (reply, name) => x402.decodeHeader(reply.headers[name]);
const paymentFor = (requirements, transaction, accepted = requirements) => x402.encodeHeader({ x402Version: 2, resource: { url: "http://localhost/quote" }, accepted, payload: { transaction } });
const ask = (paywall, payment) => paywall.handle({ url: quoteUrl, headers: { host: "localhost:4021", ...(payment ? { [x402.HEADERS.payment]: payment } : {}) } });

async function rawTransfer(entries, { feePayer = SELLER, start = NOW - 8, signer = buyerKey, token } = {}) {
  const tx = new TransferTransaction();
  for (const [account, tinybars] of entries) {
    if (token) tx.addTokenTransfer(TokenId.fromString(token), AccountId.fromString(account), tinybars);
    else tx.addHbarTransfer(AccountId.fromString(account), Hbar.fromTinybars(tinybars));
  }
  tx.setTransactionId(TransactionId.withValidStart(AccountId.fromString(feePayer), new Timestamp(start, 0))).setNodeAccountIds([AccountId.fromString("0.0.3")]).freeze();
  if (signer) await tx.sign(signer);
  return Buffer.from(tx.toBytes()).toString("base64");
}

describe("x402 quote seller", () => {
  it("answers 402 with version 2 payment terms for HBAR on Hedera testnet", async () => {
    const { paywall } = setup();
    const reply = await ask(paywall);
    assert.equal(reply.status, 402);
    const required = headerOf(reply, x402.HEADERS.required);
    assert.equal(required.x402Version, 2);
    assert.equal(required.resource.url, `http://localhost:4021${quoteUrl}`);
    assert.deepEqual(required.accepts, [{ scheme: "exact", network: NETWORK, amount: "1000000", asset: "0.0.0", payTo: SELLER, maxTimeoutSeconds: 120, extra: { feePayer: SELLER } }]);
    assert.deepEqual(JSON.parse(reply.body), required);
  });

  it("serves the quote once the buyer's signed transfer is verified, co-signed and submitted", async () => {
    const { paywall, requirements, submitted } = setup();
    const { transaction, transactionId } = await x402.signTransfer({ requirements, payer, nowSec: NOW });
    const reply = await ask(paywall, paymentFor(requirements, transaction));
    assert.equal(reply.status, 200);
    assert.deepEqual(JSON.parse(reply.body).candles.length, candles.length);
    const receipt = headerOf(reply, x402.HEADERS.response);
    assert.deepEqual(receipt, { success: true, transaction: transactionId, transactionId, network: NETWORK, payer: BUYER, amount: "1000000" });
    assert.equal(submitted.length, 1);
    assert.equal(buyerKey.publicKey.verifyTransaction(submitted[0]), true);
    assert.equal(sellerKey.publicKey.verifyTransaction(submitted[0]), true);
    assert.match(transactionId, /^0\.0\.9000@\d+\.\d+$/);
  });

  it("refuses a payment used before and one that is too old", async () => {
    const { paywall, requirements, submitted } = setup();
    const { transaction } = await x402.signTransfer({ requirements, payer, nowSec: NOW });
    assert.equal((await ask(paywall, paymentFor(requirements, transaction))).status, 200);
    const again = await ask(paywall, paymentFor(requirements, transaction));
    assert.equal(again.status, 402);
    assert.equal(headerOf(again, x402.HEADERS.response).errorReason, "invalid_exact_hedera_payload_replayed");
    const old = await x402.signTransfer({ requirements, payer, nowSec: NOW - 500 });
    const stale = await ask(paywall, paymentFor(requirements, old.transaction));
    assert.equal(headerOf(stale, x402.HEADERS.response).errorReason, "invalid_exact_hedera_payload_expired");
    assert.equal(headerOf(stale, x402.HEADERS.response).success, false);
    assert.equal(submitted.length, 1);
  });

  it("refuses transfers that do not pay the seller exactly, or that were not signed by the payer", async () => {
    const { paywall, requirements, submitted } = setup();
    const reasonFor = async (transaction, accepted) => {
      const reply = await ask(paywall, paymentFor(requirements, transaction, accepted));
      assert.equal(reply.status, 402);
      return headerOf(reply, x402.HEADERS.response).errorReason;
    };
    const cases = [
      [await rawTransfer([[BUYER, -1_000_000], [STRANGER, 1_000_000]]), "invalid_exact_hedera_payload_amount_mismatch"],
      [await rawTransfer([[BUYER, -999_999], [SELLER, 999_999]]), "invalid_exact_hedera_payload_amount_mismatch"],
      [await rawTransfer([[BUYER, -1_500_000], [SELLER, 1_000_000], [STRANGER, 500_000]]), "invalid_exact_hedera_payload_extra_positive_transfers"],
      [await rawTransfer([[BUYER, -1_000_000], [SELLER, 1_000_000]], { feePayer: STRANGER }), "invalid_exact_hedera_payload_fee_payer_mismatch"],
      [await rawTransfer([[BUYER, -5], [SELLER, 5]], { token: "0.0.429274" }), "invalid_exact_hedera_payload_asset_mismatch"],
      [await rawTransfer([[BUYER, -1_000_000], [SELLER, 1_000_000]], { signer: null }), "invalid_exact_hedera_payload_signature_invalid"],
      [await rawTransfer([[BUYER, -1_000_000], [SELLER, 1_000_000]], { signer: strangerKey }), "invalid_exact_hedera_payload_signature_invalid"],
      ["bm90IGEgdHJhbnNhY3Rpb24=", "invalid_exact_hedera_payload_transaction_could_not_be_decoded"],
    ];
    for (const [transaction, reason] of cases) assert.equal(await reasonFor(transaction), reason);
    const good = await x402.signTransfer({ requirements, payer, nowSec: NOW });
    assert.equal(await reasonFor(good.transaction, { ...requirements, asset: "0.0.429274" }), "accepted_payment_requirements_mismatch");
    assert.equal(await reasonFor(good.transaction, { ...requirements, amount: "1" }), "accepted_payment_requirements_mismatch");
    assert.equal(await reasonFor(good.transaction, { ...requirements, network: "hedera:mainnet" }), "network_mismatch");
    assert.equal(submitted.length, 0);
  });

  it("never lets the fee payer be the one who is debited", async () => {
    const requirements = x402.requirementsFor({ network: NETWORK, payTo: STRANGER, feePayer: SELLER, priceHbar: PRICE_HBAR });
    const seen = x402.inspect(await rawTransfer([[SELLER, -1_000_000], [STRANGER, 1_000_000]], { signer: null }));
    assert.equal(x402.transferProblem(seen, requirements), "invalid_exact_hedera_payload_fee_payer_transferring_hbar");
  });

  it("rejects malformed requests and takes no payment when the quote cannot be read", async () => {
    const { paywall, requirements, submitted } = setup({
      quote: async () => {
        throw new Error("exchange down");
      },
    });
    assert.equal((await paywall.handle({ url: "/other", headers: {} })).status, 404);
    assert.equal((await paywall.handle({ url: "/quote?from=5&to=1", headers: {} })).status, 400);
    assert.equal((await ask(paywall, "%%%")).status, 400);
    assert.equal((await ask(paywall, x402.encodeHeader({ x402Version: 1, payload: {} }))).status, 400);
    const { transaction } = await x402.signTransfer({ requirements, payer, nowSec: NOW });
    await assert.rejects(ask(paywall, paymentFor(requirements, transaction)), /exchange down/);
    assert.equal(submitted.length, 0);
  });
});

describe("basis buys its quote over x402", () => {
  let server;
  let hits;

  async function shop({ priceHbar, records = {}, maxPriceHbar, accepts } = {}) {
    const seller = setup({ priceHbar });
    const paywall = accepts ? createQuotePaywall({ requirements: accepts, ledger: { verify: async () => ({ ok: false, reason: "unused" }) }, quote: async () => ({}), description: "other" }) : seller.paywall;
    server = await paywall.listen(0);
    hits = 0;
    server.on("request", () => {
      hits += 1;
    });
    const onName = {
      [X402_ENDPOINT_KEY]: `http://127.0.0.1:${server.address().port}/quote`,
      address: SELLER_ADDRESS,
      [PAYMENT_KEY]: HBAR_ON_HEDERA_TESTNET,
      ...records,
    };
    const names = { readText: async (name, key) => onName[key] || "", readAddress: async () => onName.address, readData: async (name, key) => onName[key] || "0x" };
    const lines = [];
    const signed = [];
    const sign = async (input) => {
      const out = await x402.signTransfer(input);
      signed.push(out.transactionId);
      return out;
    };
    const quotes = createPaidQuote({ names, sellerName: SELLER_NAME, payer, network: NETWORK, mirror: seller.mirror, maxPriceHbar, sign, log: (who, msg) => lines.push(msg) });
    return { quotes, lines, signed, submitted: seller.submitted };
  }

  afterEach(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    server = null;
  });

  it("pays once per round over real HTTP and gets a market view from the paid candles", async () => {
    const { quotes, lines, signed, submitted } = await shop();
    const first = await quotes.marketFor(12, prints, NOW);
    assert.deepEqual(first.paid, { txId: signed[0], amountHbar: 0.01, seller: SELLER_NAME });
    assert.equal(first.market.source, `test via ${SELLER_NAME}`);
    assert.equal(typeof first.market.gap, "number");
    assert.equal(hits, 2);
    assert.equal(await quotes.marketFor(12, prints, NOW), first);
    assert.equal(hits, 2);
    const next = await quotes.marketFor(13, prints, NOW);
    assert.notEqual(next.paid.txId, first.paid.txId);
    assert.equal(submitted.length, 2);
    assert.match(lines[0], /r12: paid 0\.01 HBAR to data\.antera\.eth/);
  });

  it("signs nothing when the price is above its cap, the payee is not the account on the ENS name, or the name asks for another asset", async () => {
    const refusals = [
      [{ priceHbar: 0.1 }, /asks 0\.1 HBAR, above the 0\.05 HBAR cap/],
      [{ records: { address: "0x00000000000000000000000000000000000000B2" } }, /asks to pay 0\.0\.9000, which is not the account on data\.antera\.eth/],
      [{ records: { [PAYMENT_KEY]: "0x0001000002012801" } }, /does not ask for HBAR on Hedera testnet/],
      [{ records: { [X402_ENDPOINT_KEY]: "" } }, /has no x402 endpoint/],
      [{ accepts: { scheme: "exact", network: NETWORK, amount: "1000", asset: "0.0.429274", payTo: SELLER, maxTimeoutSeconds: 120, extra: { feePayer: SELLER } } }, /does not take HBAR on hedera:testnet/],
    ];
    for (const [options, message] of refusals) {
      const { quotes, lines, signed, submitted } = await shop(options);
      assert.equal(await quotes.marketFor(12, prints, NOW), null);
      assert.equal(await quotes.marketFor(12, prints, NOW), null);
      assert.deepEqual([signed.length, submitted.length, lines.length], [0, 0, 1]);
      assert.match(lines[0], message);
      assert.match(lines[0], /using the free one/);
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
  });

  it("forecasts from the paid quote and records the payment, or falls back to the free context without one", async () => {
    const basis = createBasis();
    const free = { prints, now: NOW, roundId: 12, market: { gap: 0.001, ageSec: 60 } };
    const paid = { txId: "0.0.9000@1796499992.000000000", amountHbar: 0.01, seller: SELLER_NAME };
    const bought = paidForecaster(basis, { marketFor: async () => ({ market: { gap: 0.004, ageSec: 60 }, paid }) });
    assert.deepEqual(await bought(free), { ...basis({ market: { gap: 0.004, ageSec: 60 } }), paid });
    const failed = paidForecaster(basis, { marketFor: async () => null });
    assert.deepEqual(await failed(free), basis(free));
    assert.equal("paid" in (await failed(free)), false);
    const unasked = paidForecaster(basis, {
      marketFor: async () => {
        throw new Error("must not be called without prints");
      },
    });
    assert.deepEqual(await unasked({ market: free.market }), basis(free));
  });

  it("stays off unless X402_DATA=on, and stays off when its files are missing", () => {
    const lines = [];
    assert.equal(paidQuoteFromEnv({ root: __dirname, log: () => lines.push("called"), env: {} }), null);
    assert.equal(paidQuoteFromEnv({ root: __dirname, log: (who, msg) => lines.push(msg), env: { X402_DATA: "on" } }), null);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /paid data is off/);
  });

  it("describes the seller on its ENS name as a service, not an agent", () => {
    const context = JSON.parse(serviceContext({ label: "data", text: "Sells the quote.", sells: "HBAR/USDT one-minute closes", priceHbar: 0.01 }));
    assert.deepEqual(context, { name: "data", kind: "service", description: "Sells the quote.", sells: "HBAR/USDT one-minute closes", priceHbar: 0.01, pay: "x402 exact, native HBAR on hedera:testnet", status: "active" });
  });
});

describe("forecast record with a payment", () => {
  it("carries the payment and still fits one HCS message", async () => {
    const wallet = ethers.Wallet.createRandom();
    const published = [];
    const paid = { txId: "0.0.11701494@1796499992.000000000", amountHbar: 0.01, seller: SELLER_NAME };
    let entry = { bond: 0n, revealed: false, commitHash: ethers.ZeroHash };
    const sent = { wait: async () => ({ hash: "0xsent" }) };
    const contract = { commit: async () => sent, reveal: async () => sent };
    const rounds = {
      target: "0xfA7Eb751E98Bd0b7344Ef540e703D687CBB505fF",
      connect: () => contract,
      agents: async () => ({ joined: true }),
      pending: async () => 0n,
      entryOf: async () => entry,
      commitmentOf: async () => ethers.ZeroHash,
    };
    const forecasts = [{ probBps: 5267, rationale: "r".repeat(200), paid }, { probBps: 5100, rationale: "free" }];
    const agent = createAgent({ name: "basis", wallet, rounds, bondHbar: 2, forecast: async () => forecasts.shift(), weibarsPerUnit: 10_000_000_000n, log: () => {}, publish: async (record) => published.push({ ...record, contract: "0.0.11739184" }) });
    for (const roundId of [12n, 13n]) {
      const status = { roundId, phase: 1, commitEnd: BigInt(NOW + 100), revealEnd: BigInt(NOW + 280) };
      entry = { bond: 0n, revealed: false, commitHash: ethers.ZeroHash };
      await agent.tick(status, NOW, {});
      entry = { bond: 1n, revealed: false, commitHash: ethers.ZeroHash };
      await agent.tick(status, NOW + 105, {});
    }
    assert.deepEqual(published[0].paid, paid);
    assert.ok(Buffer.byteLength(JSON.stringify(published[0])) < 1024);
    assert.equal("paid" in published[1], false);
  });
});
