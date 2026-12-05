const { loadEnv, resolveOperator, normalizeEcdsaKey } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { fetchCandles } = require("../src/rounds/spot");
const { createQuotePaywall } = require("../src/adapters/x402/quotePaywall");
const { networkOf, requirementsFor, createHederaLedger } = require("../src/adapters/x402/hederaExact");

const PORT = 4021;
const PRICE_HBAR = 0.01;

const log = (msg) => console.log(`${new Date().toISOString().slice(11, 19)} seller   ${msg}`);

function sellerAccount(env) {
  const operator = resolveOperator("testnet", env);
  const id = (env.DATA_SELLER_ACCOUNT || "").trim() || operator?.id;
  const key = normalizeEcdsaKey(env.DATA_SELLER_KEY) || (operator && id === operator.id ? operator.key : null);
  if (!id || !key) throw new Error("set DATA_SELLER_ACCOUNT and DATA_SELLER_KEY, or HEDERA_TESTNET_ID and HEDERA_TESTNET_KEY, in .env");
  return { id, key };
}

async function main() {
  loadEnv();
  const net = getNetworkConfig("testnet");
  const seller = sellerAccount(process.env);
  const priceHbar = Number(process.env.DATA_PRICE_HBAR || PRICE_HBAR);
  const port = Number(process.env.DATA_SELLER_PORT || PORT);
  const host = process.env.DATA_SELLER_HOST || "127.0.0.1";
  const requirements = requirementsFor({ network: networkOf(net), payTo: seller.id, feePayer: seller.id, priceHbar });
  const paywall = createQuotePaywall({
    requirements,
    ledger: createHederaLedger({ networkConfig: net, feePayer: seller }),
    quote: fetchCandles,
    description: "HBAR/USDT one-minute closes from a public exchange",
    publicUrl: process.env.DATA_SELLER_URL || undefined,
    log,
  });
  await paywall.listen(port, host);
  log(`quote for ${priceHbar} HBAR to ${seller.id} on http://${host}:${port}/quote (x402 version 2, exact, ${requirements.network})`);
}

main().catch((err) => {
  console.error(`data-seller failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
