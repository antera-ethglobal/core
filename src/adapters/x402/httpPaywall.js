const http = require("node:http");
const { Hbar, TransferTransaction, AccountId } = require("@hiero-ledger/sdk");
const { buildHederaSdkClient, formatHashscanTx } = require("../hedera/auditBus");

function createX402PaywallAdapter({
  mode = "simulated",
  networkConfig,
  sellerAccount,
  buyerResolver,
  feedPriceHbar = 0.02,
  alphaPriceHbar = 0.05,
  auditBus,
}) {
  const ledger = [];
  const usedProofs = new Set();
  let currentIntel = {
    regime: "BULLISH_IMPULSE",
    realizedVolBps: 155,
    orderflowImbalance: 0.38,
    anomalyDetected: false,
  };
  let latestAlpha = {
    headline: "No settled alpha yet",
    confidenceBps: 0,
  };
  let server = null;
  let baseUrl = null;

  function setIntel(patch) {
    currentIntel = { ...currentIntel, ...patch };
  }

  function setLatestAlpha(alpha) {
    latestAlpha = { ...alpha, updatedAt: Date.now() };
  }

  async function sendHederaPayment(payerAccount, payeeId, amountHbar) {
    if (mode !== "hedera") {
      return {
        txId: `sim-x402-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        explorerLink: null,
      };
    }
    const { sdk } = buildHederaSdkClient(networkConfig, payerAccount);
    try {
      const tinybars = Math.round(amountHbar * 1e8);
      const tx = await new TransferTransaction()
        .addHbarTransfer(AccountId.fromString(payerAccount.id), Hbar.fromTinybars(-tinybars))
        .addHbarTransfer(AccountId.fromString(payeeId), Hbar.fromTinybars(tinybars))
        .setTransactionMemo("x402:zoebius")
        .execute(sdk);
      await tx.getReceipt(sdk);
      const txId = tx.transactionId.toString();
      return {
        txId,
        explorerLink: formatHashscanTx(networkConfig.explorerUrl, txId),
      };
    } finally {
      sdk.close();
    }
  }

  async function startServer(port = 0) {
    if (server) return baseUrl;
    server = http.createServer(async (req, res) => {
      const isIntel = req.url.startsWith("/intel/");
      const isAlpha = req.url.startsWith("/alpha/");
      if (!isIntel && !isAlpha) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "not_found" }));
        return;
      }

      const requiredAmount = isIntel ? feedPriceHbar : alphaPriceHbar;
      const paymentHeader = req.headers["x-payment"];
      if (!paymentHeader) {
        const challenge = {
          x402Version: 1,
          scheme: "exact",
          network: `hedera:${networkConfig?.name || "testnet"}`,
          payTo: sellerAccount?.id || "0.0.seller",
          maxAmountRequired: String(Math.round(requiredAmount * 1e8)),
          asset: "HBAR",
          amountHbar: requiredAmount,
          resource: req.url,
        };
        res.writeHead(402, {
          "content-type": "application/json",
          "x-payment-required": Buffer.from(JSON.stringify(challenge)).toString("base64"),
        });
        res.end(JSON.stringify({ error: "payment_required", challenge }));
        return;
      }

      let decoded;
      try {
        decoded = JSON.parse(Buffer.from(paymentHeader, "base64").toString("utf8"));
      } catch {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_payment_header" }));
        return;
      }

      if (!decoded.txId || usedProofs.has(decoded.txId)) {
        res.writeHead(402, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "missing_or_replayed_payment" }));
        return;
      }
      usedProofs.add(decoded.txId);

      const settleHeader = Buffer.from(
        JSON.stringify({ settled: true, transaction: decoded.txId, network: `hedera:${networkConfig?.name || "testnet"}` }),
      ).toString("base64");

      res.writeHead(200, {
        "content-type": "application/json",
        "x-payment-response": settleHeader,
      });
      res.end(JSON.stringify(isIntel ? currentIntel : latestAlpha));
    });

    await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
    return baseUrl;
  }

  async function stopServer() {
    if (!server) return;
    await new Promise((resolve) => server.close(resolve));
    server = null;
    baseUrl = null;
  }

  async function purchaseFeed({ buyerAccountId, buyerAddress, feedName }) {
    const host = await startServer();
    const url = `${host}/intel/${feedName}`;
    const first = await fetch(url);
    if (first.status !== 402) {
      throw new Error(`Expected HTTP 402 challenge, received ${first.status}`);
    }
    const challengeBody = await first.json();
    const quoteHbar = challengeBody.challenge.amountHbar;
    const payTo = challengeBody.challenge.payTo;

    const payerCreds = buyerResolver ? buyerResolver(buyerAccountId, buyerAddress) : null;
    const payment = await sendHederaPayment(payerCreds, payTo, quoteHbar);

    const proofHeader = Buffer.from(
      JSON.stringify({
        txId: payment.txId,
        payer: buyerAccountId || buyerAddress,
        amountHbar: quoteHbar,
      }),
    ).toString("base64");

    const second = await fetch(url, {
      headers: { "x-payment": proofHeader },
    });
    if (!second.ok) {
      throw new Error(`Paid x402 retry failed with HTTP ${second.status}`);
    }
    const data = await second.json();

    const receipt = {
      direction: "EXPENSE",
      protocol: "x402",
      payer: buyerAccountId || buyerAddress,
      payee: payTo,
      amountHbar: quoteHbar,
      feedName,
      txId: payment.txId,
      explorerLink: payment.explorerLink,
      timestamp: Date.now(),
    };
    ledger.push(receipt);

    if (auditBus) {
      await auditBus.publish({
        type: "X402_SETTLEMENT",
        direction: "EXPENSE",
        payer: receipt.payer,
        payee: receipt.payee,
        amountHbar: quoteHbar,
        txId: payment.txId,
      });
    }

    return { data, receipt };
  }

  async function recordSale({ buyerAccountId, sellerAccountId, amountHbar, endpoint, txId, explorerLink }) {
    const receipt = {
      direction: "REVENUE",
      protocol: "x402",
      payer: buyerAccountId,
      payee: sellerAccountId || sellerAccount?.id,
      amountHbar,
      endpoint,
      txId: txId || `x402-rev-${Date.now()}`,
      explorerLink: explorerLink || null,
      timestamp: Date.now(),
    };
    ledger.push(receipt);
    if (auditBus) {
      await auditBus.publish({
        type: "X402_SETTLEMENT",
        direction: "REVENUE",
        payer: receipt.payer,
        payee: receipt.payee,
        amountHbar,
        txId: receipt.txId,
      });
    }
    return receipt;
  }

  async function getBooks() {
    const totalRevenueHbar = ledger
      .filter((e) => e.direction === "REVENUE")
      .reduce((s, e) => s + e.amountHbar, 0);
    const totalExpenseHbar = ledger
      .filter((e) => e.direction === "EXPENSE")
      .reduce((s, e) => s + e.amountHbar, 0);
    return {
      paywallUrl: baseUrl,
      totalRevenueHbar: Number(totalRevenueHbar.toFixed(4)),
      totalExpenseHbar: Number(totalExpenseHbar.toFixed(4)),
      netMarginHbar: Number((totalRevenueHbar - totalExpenseHbar).toFixed(4)),
      entries: [...ledger],
    };
  }

  return {
    setIntel,
    setLatestAlpha,
    startServer,
    stopServer,
    purchaseFeed,
    recordSale,
    getBooks,
  };
}

module.exports = {
  createX402PaywallAdapter,
};
