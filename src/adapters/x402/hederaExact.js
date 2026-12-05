const { TransferTransaction, Transaction, TransactionId, AccountId, Hbar, PrivateKey, PublicKey, Timestamp } = require("@hiero-ledger/sdk");
const { buildHederaSdkClient } = require("../hedera/auditBus");

const X402_VERSION = 2;
const SCHEME = "exact";
const HBAR_ASSET = "0.0.0";
const HEADERS = { required: "payment-required", payment: "payment-signature", response: "payment-response" };
const NODES = ["0.0.3", "0.0.4", "0.0.5"];
const TINYBARS = 100_000_000;
const TIMEOUT_SEC = 120;
const START_BACK_SEC = 8;
const RESYNC_MS = 60_000;
const ENTITY_ID = /^\d+\.\d+\.\d+$/;

const networkOf = (networkConfig) => `hedera:${networkConfig.name}`;
const toTinybars = (hbar) => String(Math.round(hbar * TINYBARS));
const toHbar = (tinybars) => Number(tinybars) / TINYBARS;
const encodeHeader = (value) => Buffer.from(JSON.stringify(value)).toString("base64");
const decodeHeader = (text) => JSON.parse(Buffer.from(String(text), "base64").toString("utf8"));
const keyOf = (raw) => PrivateKey.fromStringECDSA(raw.replace(/^0x/, ""));

function requirementsFor({ network, payTo, feePayer, priceHbar }) {
  return { scheme: SCHEME, network, amount: toTinybars(priceHbar), asset: HBAR_ASSET, payTo, maxTimeoutSeconds: TIMEOUT_SEC, extra: { feePayer } };
}

function acceptedProblem(accepted, requirements) {
  if (!accepted || accepted.scheme !== SCHEME) return "unsupported_scheme";
  if (accepted.network !== requirements.network) return "network_mismatch";
  const same = ["asset", "amount", "payTo", "maxTimeoutSeconds"].every((field) => accepted[field] === requirements[field]);
  return same && accepted.extra?.feePayer === requirements.extra.feePayer ? null : "accepted_payment_requirements_mismatch";
}

function inspect(transactionBase64) {
  const tx = Transaction.fromBytes(Buffer.from(transactionBase64, "base64"));
  const transfer = tx instanceof TransferTransaction;
  return {
    tx,
    transfer,
    transactionId: tx.transactionId.toString(),
    feePayer: tx.transactionId.accountId.toString(),
    validStart: Number(tx.transactionId.validStart.seconds),
    hbar: transfer ? [...tx.hbarTransfers].map(([account, amount]) => ({ account: account.toString(), tinybars: BigInt(amount.toTinybars().toString()) })) : [],
    otherAssets: transfer ? tx.tokenTransfers.size + tx.nftTransfers.size : 0,
  };
}

function transferProblem(seen, requirements) {
  const { payTo, amount, extra } = requirements;
  if (!seen.transfer) return "invalid_exact_hedera_payload_contains_non_transfer_ops";
  if (seen.feePayer !== extra.feePayer) return "invalid_exact_hedera_payload_fee_payer_mismatch";
  if (seen.otherAssets > 0) return "invalid_exact_hedera_payload_asset_mismatch";
  if (seen.hbar.some((entry) => entry.account === extra.feePayer && entry.tinybars < 0n)) return "invalid_exact_hedera_payload_fee_payer_transferring_hbar";
  const net = new Map();
  for (const { account, tinybars } of seen.hbar) net.set(account, (net.get(account) || 0n) + tinybars);
  if ([...net.values()].reduce((sum, value) => sum + value, 0n) !== 0n) return "invalid_exact_hedera_payload_hbar_sum_non_zero";
  if ((net.get(payTo) || 0n) !== BigInt(amount)) return "invalid_exact_hedera_payload_amount_mismatch";
  if ([...net].some(([account, value]) => account !== payTo && value > 0n)) return "invalid_exact_hedera_payload_extra_positive_transfers";
  return null;
}

const payersOf = (seen) => [...new Set(seen.hbar.filter((entry) => entry.tinybars < 0n).map((entry) => entry.account))];

async function signTransfer({ requirements, payer, nowSec, nodes = NODES }) {
  const amount = BigInt(requirements.amount);
  if (amount <= 0n) throw new Error("amount must be greater than zero");
  const start = new Timestamp(Math.floor(nowSec) - START_BACK_SEC, Math.floor(Math.random() * 1_000_000_000));
  const tx = new TransferTransaction()
    .addHbarTransfer(AccountId.fromString(payer.id), Hbar.fromTinybars((-amount).toString()))
    .addHbarTransfer(AccountId.fromString(requirements.payTo), Hbar.fromTinybars(amount.toString()))
    .setTransactionId(TransactionId.withValidStart(AccountId.fromString(requirements.extra.feePayer), start))
    .setNodeAccountIds(nodes.map((id) => AccountId.fromString(id)))
    .freeze();
  const signed = await tx.sign(keyOf(payer.key));
  return { transaction: Buffer.from(signed.toBytes()).toString("base64"), transactionId: tx.transactionId.toString() };
}

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

function createMirror(mirrorUrl, read = getJson) {
  let offset = 0;
  let syncedAt = 0;
  const account = (id) => read(`${mirrorUrl}/accounts/${encodeURIComponent(id)}`);

  async function nowSec() {
    if (Date.now() - syncedAt > RESYNC_MS) {
      const body = await read(`${mirrorUrl}/blocks?limit=1&order=desc`);
      offset = Number(body.blocks[0].timestamp.to) - Date.now() / 1000;
      syncedAt = Date.now();
    }
    return Date.now() / 1000 + offset;
  }

  async function evmAddressOf(id) {
    return (await account(id)).evm_address;
  }

  async function publicKeyOf(id) {
    const { key } = await account(id);
    if (!key || key._type !== "ECDSA_SECP256K1") return null;
    return PublicKey.fromStringECDSA(key.key);
  }

  return { nowSec, evmAddressOf, publicKeyOf };
}

function createHederaLedger({ networkConfig, feePayer, mirror = createMirror(networkConfig.mirrorUrl), submit }) {
  const used = new Set();

  async function send(tx) {
    const { sdk } = buildHederaSdkClient(networkConfig, feePayer);
    try {
      const response = await tx.execute(sdk);
      await response.getReceipt(sdk);
      return response.transactionId.toString();
    } finally {
      sdk.close();
    }
  }

  async function verify(payload, requirements) {
    const mismatch = acceptedProblem(payload.accepted, requirements);
    if (mismatch) return { ok: false, reason: mismatch, payer: "" };
    let seen;
    try {
      seen = inspect(payload.payload.transaction);
    } catch {
      return { ok: false, reason: "invalid_exact_hedera_payload_transaction_could_not_be_decoded", payer: "" };
    }
    const problem = transferProblem(seen, requirements);
    if (problem) return { ok: false, reason: problem, payer: "" };
    const payers = payersOf(seen);
    const payer = payers[0] || "";
    for (const account of payers) {
      const key = await mirror.publicKeyOf(account).catch(() => null);
      if (!key || !key.verifyTransaction(seen.tx)) return { ok: false, reason: "invalid_exact_hedera_payload_signature_invalid", payer };
    }
    const age = (await mirror.nowSec()) - seen.validStart;
    if (age > requirements.maxTimeoutSeconds || age < -START_BACK_SEC) return { ok: false, reason: "invalid_exact_hedera_payload_expired", payer };
    if (used.has(seen.transactionId)) return { ok: false, reason: "invalid_exact_hedera_payload_replayed", payer };
    return { ok: true, payer, transactionId: seen.transactionId, seen };
  }

  async function settle(payload, requirements) {
    const checked = await verify(payload, requirements);
    if (!checked.ok) return checked;
    used.add(checked.transactionId);
    try {
      const signed = await checked.seen.tx.sign(keyOf(feePayer.key));
      const transactionId = await (submit || send)(signed);
      return { ok: true, payer: checked.payer, transactionId };
    } catch (err) {
      return { ok: false, reason: "transaction_failed", message: err.message, payer: checked.payer };
    }
  }

  return { verify, settle };
}

module.exports = {
  X402_VERSION,
  SCHEME,
  HBAR_ASSET,
  HEADERS,
  ENTITY_ID,
  networkOf,
  toTinybars,
  toHbar,
  encodeHeader,
  decodeHeader,
  requirementsFor,
  acceptedProblem,
  inspect,
  transferProblem,
  payersOf,
  signTransfer,
  createMirror,
  createHederaLedger,
};
