const http = require("node:http");
const { X402_VERSION, HEADERS, encodeHeader, decodeHeader } = require("./hederaExact");

const MAX_SPAN_SEC = 86_400;

function createQuotePaywall({ requirements, ledger, quote, path = "/quote", description, publicUrl, log = () => {} }) {
  const json = (status, body, headers = {}) => ({ status, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

  function required(url, error) {
    const body = { x402Version: X402_VERSION, error, resource: { url, description, mimeType: "application/json" }, accepts: [requirements] };
    return json(402, body, { [HEADERS.required]: encodeHeader(body) });
  }

  function refused(reason, payer) {
    log(`refused: ${reason}`);
    return json(402, {}, { [HEADERS.response]: encodeHeader({ success: false, errorReason: reason, transaction: "", network: requirements.network, payer: payer || "" }) });
  }

  async function handle({ url, headers = {} }) {
    const target = new URL(url, publicUrl || `http://${headers.host || "localhost"}`);
    if (target.pathname !== path) return json(404, { error: "not_found" });
    const from = Number(target.searchParams.get("from"));
    const to = Number(target.searchParams.get("to"));
    if (!Number.isInteger(from) || !Number.isInteger(to) || from <= 0 || to <= from || to - from > MAX_SPAN_SEC) {
      return json(400, { error: "from and to must be unix seconds, at most a day apart" });
    }
    const header = headers[HEADERS.payment];
    if (!header) return required(target.href, "PAYMENT-SIGNATURE header is required");
    let payment;
    try {
      payment = decodeHeader(header);
    } catch {
      return json(400, { error: "invalid_payment_payload" });
    }
    if (!payment || payment.x402Version !== X402_VERSION || typeof payment.payload?.transaction !== "string") return json(400, { error: "invalid_payment_payload" });
    const checked = await ledger.verify(payment, requirements);
    if (!checked.ok) return refused(checked.reason, checked.payer);
    const data = await quote(from, to);
    const settled = await ledger.settle(payment, requirements);
    if (!settled.ok) return refused(settled.reason, settled.payer);
    log(`sold ${from}-${to} to ${settled.payer} ${settled.transactionId}`);
    const receipt = { success: true, transaction: settled.transactionId, transactionId: settled.transactionId, network: requirements.network, payer: settled.payer, amount: requirements.amount };
    return json(200, data, { [HEADERS.response]: encodeHeader(receipt) });
  }

  function listen(port, host = "127.0.0.1") {
    const server = http.createServer(async (req, res) => {
      const reply = await handle({ url: req.url, headers: req.headers }).catch((err) => {
        log(`error: ${err.shortMessage || err.message}`);
        return json(500, { error: "quote_unavailable" });
      });
      res.writeHead(reply.status, reply.headers);
      res.end(reply.body);
    });
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => resolve(server));
    });
  }

  return { handle, listen };
}

module.exports = { createQuotePaywall, MAX_SPAN_SEC };
