const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { getNetworkConfig } = require("../config/networks");
const { marketAt } = require("./market");
const { ROSTER } = require("./roster");
const { createNames, sepoliaProvider, HEDERA_TESTNET_COIN_TYPE, PAYMENT_KEY, HBAR_ON_HEDERA_TESTNET, X402_ENDPOINT_KEY } = require("./names");
const { X402_VERSION, SCHEME, HBAR_ASSET, HEADERS, ENTITY_ID, networkOf, toHbar, encodeHeader, decodeHeader, signTransfer, createMirror } = require("../adapters/x402/hederaExact");

const SELLER_LABEL = "data";
const MAX_PRICE_HBAR = 0.05;
const TIMEOUT_MS = 15_000;

const sameAddress = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

function createPaidQuote({ names, sellerName, payer, network, mirror, maxPriceHbar = MAX_PRICE_HBAR, sign = signTransfer, request = fetch, log = () => {} }) {
  let round = null;
  let held = null;

  async function sellerOf() {
    const [endpoint, address, preference] = await Promise.all([
      names.readText(sellerName, X402_ENDPOINT_KEY),
      names.readAddress(sellerName, HEDERA_TESTNET_COIN_TYPE),
      names.readData(sellerName, PAYMENT_KEY),
    ]);
    if (!/^https?:\/\//.test(endpoint)) throw new Error(`${sellerName} has no x402 endpoint`);
    if (ethers.hexlify(preference) !== HBAR_ON_HEDERA_TESTNET) throw new Error(`${sellerName} does not ask for HBAR on Hedera testnet`);
    return { endpoint, address };
  }

  async function offerFrom(required, seller) {
    if (!required || required.x402Version !== X402_VERSION || !Array.isArray(required.accepts)) throw new Error("the seller did not answer with x402 version 2");
    const offer = required.accepts.find((entry) => entry.scheme === SCHEME && entry.network === network && entry.asset === HBAR_ASSET);
    if (!offer) throw new Error(`the seller does not take HBAR on ${network}`);
    if (!ENTITY_ID.test(offer.payTo) || !ENTITY_ID.test(offer.extra?.feePayer || "") || !/^[1-9]\d*$/.test(offer.amount)) throw new Error("the seller's payment terms are malformed");
    if (offer.extra.feePayer === payer.id) throw new Error("the seller names the buyer as fee payer");
    if (toHbar(offer.amount) > maxPriceHbar) throw new Error(`the seller asks ${toHbar(offer.amount)} HBAR, above the ${maxPriceHbar} HBAR cap`);
    if (!sameAddress(await mirror.evmAddressOf(offer.payTo), seller.address)) throw new Error(`the seller asks to pay ${offer.payTo}, which is not the account on ${sellerName}`);
    return offer;
  }

  async function buy(from, to) {
    const seller = await sellerOf();
    const url = new URL(seller.endpoint);
    url.searchParams.set("from", from);
    url.searchParams.set("to", to);
    const first = await request(url.href, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (first.status !== 402) throw new Error(`expected HTTP 402 from ${sellerName}, got ${first.status}`);
    const required = decodeHeader(first.headers.get(HEADERS.required));
    const offer = await offerFrom(required, seller);
    const { transaction, transactionId } = await sign({ requirements: offer, payer, nowSec: await mirror.nowSec() });
    const payment = { x402Version: X402_VERSION, resource: required.resource, accepted: offer, payload: { transaction } };
    const second = await request(url.href, { headers: { [HEADERS.payment]: encodeHeader(payment) }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const receiptHeader = second.headers.get(HEADERS.response);
    const receipt = receiptHeader ? decodeHeader(receiptHeader) : null;
    if (second.status !== 200 || !receipt?.success) throw new Error(`payment refused: ${receipt?.errorReason || `HTTP ${second.status}`}`);
    if (receipt.transaction !== transactionId) throw new Error("the seller settled a different transaction");
    const { source, candles } = await second.json();
    return { source, candles, paid: { txId: transactionId, amountHbar: toHbar(offer.amount), seller: sellerName } };
  }

  async function marketFor(roundId, prints, now) {
    if (round === roundId) return held;
    round = roundId;
    held = null;
    try {
      let paid = null;
      const market = await marketAt(prints, now, async (from, to) => {
        const bought = await buy(from, to);
        paid = bought.paid;
        return { source: `${bought.source} via ${sellerName}`, candles: bought.candles };
      });
      if (paid) {
        held = { market, paid };
        log("x402", `r${roundId}: paid ${paid.amountHbar} HBAR to ${sellerName} for the quote ${paid.txId}`);
      }
    } catch (err) {
      log("x402", `r${roundId}: no paid quote (${err.shortMessage || err.message}); using the free one`);
    }
    return held;
  }

  return { buy, marketFor };
}

function paidForecaster(forecast, quotes) {
  return async (ctx) => {
    const bought = ctx.prints && ctx.roundId ? await quotes.marketFor(ctx.roundId, ctx.prints, ctx.now) : null;
    if (!bought || !bought.market) return forecast(ctx);
    const result = await forecast({ ...ctx, market: bought.market });
    return result && { ...result, paid: bought.paid };
  };
}

function paidQuoteFromEnv({ root, log, env = process.env }) {
  if (env.X402_DATA !== "on") return null;
  try {
    const deployment = JSON.parse(fs.readFileSync(path.join(root, "deployments", "sepolia-ens.json"), "utf8"));
    const accounts = JSON.parse(fs.readFileSync(path.join(root, ".accounts.testnet.json"), "utf8"));
    const account = accounts[ROSTER.find((r) => r.name === "basis").account];
    if (!account) throw new Error("no basis account in .accounts.testnet.json");
    const net = getNetworkConfig("testnet");
    const sellerName = `${env.X402_SELLER_LABEL || SELLER_LABEL}.${deployment.parent}`;
    log("x402", `basis buys its quote from ${sellerName}, at most ${Number(env.X402_MAX_PRICE_HBAR || MAX_PRICE_HBAR)} HBAR a round`);
    return createPaidQuote({
      names: createNames({ deployment, wallet: sepoliaProvider(env) }),
      sellerName,
      payer: { id: account.id, key: account.key },
      network: networkOf(net),
      mirror: createMirror(net.mirrorUrl),
      maxPriceHbar: Number(env.X402_MAX_PRICE_HBAR || MAX_PRICE_HBAR),
      log,
    });
  } catch (err) {
    log("x402", `paid data is off: ${err.shortMessage || err.message}`);
    return null;
  }
}

module.exports = { createPaidQuote, paidForecaster, paidQuoteFromEnv, SELLER_LABEL, MAX_PRICE_HBAR };
