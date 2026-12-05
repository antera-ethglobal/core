const {
  Client,
  AccountId,
  KeyList,
  PrivateKey,
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
} = require("@hiero-ledger/sdk");
const { canonicalize } = require("../../sdk/canonical");

const MAX_HCS_BYTES = 1024;

function buildHederaSdkClient(networkConfig, operator) {
  const key = PrivateKey.fromStringECDSA(operator.key.replace(/^0x/, ""));
  const sdk = networkConfig.name === "mainnet" ? Client.forMainnet() : Client.forTestnet();
  sdk.setOperator(AccountId.fromString(operator.id), key);
  return { sdk, key };
}

function formatHashscanTx(explorerUrl, txId) {
  if (!txId) return null;
  if (txId.startsWith("0x")) {
    return `${explorerUrl}/transaction/${txId}`;
  }
  const parts = txId.split("@");
  if (parts.length === 2) {
    return `${explorerUrl}/transaction/${parts[0]}-${parts[1].replace(".", "-")}`;
  }
  return `${explorerUrl}/transaction/${txId}`;
}

async function createGuardedTopic(networkConfig, operator, memo, writerKeys) {
  const writers = new KeyList(writerKeys.map((k) => PrivateKey.fromStringECDSA(k.replace(/^0x/, "")).publicKey), 1);
  const { sdk } = buildHederaSdkClient(networkConfig, operator);
  try {
    const tx = await new TopicCreateTransaction().setTopicMemo(memo).setSubmitKey(writers).execute(sdk);
    return (await tx.getReceipt(sdk)).topicId.toString();
  } finally {
    sdk.close();
  }
}

function createHederaAuditBus({ networkConfig, operator, topicId: initialTopicId, fetchImpl = fetch }) {
  let activeTopicId = initialTopicId || null;

  async function ensureTopic(memo = "zoebius-audit-bus") {
    if (activeTopicId) return activeTopicId;
    const { sdk } = buildHederaSdkClient(networkConfig, operator);
    try {
      const tx = await new TopicCreateTransaction()
        .setTopicMemo(memo)
        .execute(sdk);
      const receipt = await tx.getReceipt(sdk);
      activeTopicId = receipt.topicId.toString();
      return activeTopicId;
    } finally {
      sdk.close();
    }
  }

  async function publish(entry) {
    const topicId = await ensureTopic();
    const compact = canonicalize(entry);
    if (Buffer.byteLength(compact, "utf8") > MAX_HCS_BYTES) {
      throw new Error("Audit record exceeds single-chunk HCS limit of 1024 bytes");
    }
    const { sdk } = buildHederaSdkClient(networkConfig, operator);
    try {
      const tx = await new TopicMessageSubmitTransaction()
        .setTopicId(topicId)
        .setMessage(compact)
        .execute(sdk);
      const receipt = await tx.getReceipt(sdk);
      const txId = tx.transactionId.toString();
      return {
        topicId,
        sequence: Number(receipt.topicSequenceNumber),
        txId,
        explorerLink: formatHashscanTx(networkConfig.explorerUrl, txId),
        topicLink: `${networkConfig.explorerUrl}/topic/${topicId}`,
        payload: entry,
      };
    } finally {
      sdk.close();
    }
  }

  async function readMessages(limit = 50, order = "asc") {
    if (!activeTopicId) return [];
    const url = `${networkConfig.mirrorUrl}/topics/${activeTopicId}/messages?limit=${limit}&order=${order}`;
    const res = await fetchImpl(url);
    if (!res.ok) {
      throw new Error(`Mirror node topic read failed: HTTP ${res.status}`);
    }
    const body = await res.json();
    return (body.messages || []).map((item) => {
      const decoded = Buffer.from(item.message, "base64").toString("utf8");
      let parsed = decoded;
      try {
        parsed = JSON.parse(decoded);
      } catch {}
      return {
        topicId: activeTopicId,
        sequence: Number(item.sequence_number),
        consensusTimestamp: item.consensus_timestamp,
        topicLink: `${networkConfig.explorerUrl}/topic/${activeTopicId}`,
        payload: parsed,
      };
    });
  }

  return {
    getTopicId: () => activeTopicId,
    ensureTopic,
    publish,
    readMessages,
  };
}

module.exports = {
  buildHederaSdkClient,
  createGuardedTopic,
  formatHashscanTx,
  createHederaAuditBus,
};
