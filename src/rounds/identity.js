const { ethers } = require("ethers");
const { canonicalize } = require("../sdk/canonical");
const { uriOf, cardFrom, ensNameOf, withEnsName, completeCard, newCard, feedbackFile } = require("./agentCard");

const IDENTITY_REGISTRY = "0x8004A818BFB912233c491871b3d84c89A494BD9e";
const REPUTATION_REGISTRY = "0x8004B663056A597Dffe9eCcC1965A193B7388713";
const TAG_SCORE = "brier";
const TAG_QUESTION = "hbar-usd-15m";
const DECIMALS = 4;
const BPS = 10_000;

const IDENTITY_ABI = [
  "function register(string agentURI) returns (uint256 agentId)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
];
const REPUTATION_ABI = [
  "function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
];

function brierBps(probBps, up) {
  const gap = (up ? BPS : 0) - probBps;
  return BPS - Math.round((gap * gap) / BPS);
}

const cardOf = (details) => uriOf(newCard({ ...details, registry: IDENTITY_REGISTRY }));

async function claimEnsName(wallet, agentId, ensName, { dryRun = false } = {}) {
  const registry = new ethers.Contract(IDENTITY_REGISTRY, IDENTITY_ABI, wallet.provider);
  const card = cardFrom(await registry.tokenURI(agentId));
  if (ensNameOf(card) === ensName) return { changed: false };
  if (dryRun) return { changed: true };
  const receipt = await (await registry.connect(wallet).setAgentURI(agentId, uriOf(withEnsName(card, ensName)))).wait();
  return { changed: true, hash: receipt.hash };
}

async function refreshCard(wallet, agentId, { dryRun = false } = {}) {
  const registry = new ethers.Contract(IDENTITY_REGISTRY, IDENTITY_ABI, wallet);
  const current = await registry.tokenURI(agentId);
  const next = uriOf(completeCard(cardFrom(current), { agentId, registry: IDENTITY_REGISTRY }));
  if (next === current) return { changed: false };
  if (dryRun) return { changed: true, gas: await registry.setAgentURI.estimateGas(agentId, next) };
  const receipt = await (await registry.setAgentURI(agentId, next)).wait();
  return { changed: true, gas: receipt.gasUsed, hash: receipt.hash };
}

async function registerAgent(wallet, card) {
  const registry = new ethers.Contract(IDENTITY_REGISTRY, IDENTITY_ABI, wallet);
  const receipt = await (await registry.register(card)).wait();
  const event = receipt.logs.map((l) => registry.interface.parseLog(l)).find((e) => e && e.name === "Registered");
  const agentId = Number(event.args.agentId);
  await refreshCard(wallet, agentId).catch((err) => console.warn(`agent #${agentId} card left without its id: ${err.shortMessage || err.message}`));
  return agentId;
}

function createReputation({ wallet, agentIds, endpoint, recordUrl, log }) {
  const registry = new ethers.Contract(REPUTATION_REGISTRY, REPUTATION_ABI, wallet);

  async function rate(name, probBps, up, record) {
    const agentId = agentIds[name];
    const value = brierBps(probBps, up);
    const { uri, hash } = feedbackFile({
      registry: IDENTITY_REGISTRY,
      agentId,
      clientAddress: wallet.address,
      value,
      valueDecimals: DECIMALS,
      createdAt: new Date().toISOString(),
      tag1: TAG_SCORE,
      tag2: TAG_QUESTION,
      endpoint,
      record,
    });
    await (await registry.giveFeedback(agentId, value, DECIMALS, TAG_SCORE, TAG_QUESTION, endpoint, uri, hash)).wait();
    log("erc8004", `${name} #${agentId} score ${value / BPS} from ${record.uri}`);
  }

  async function onOutcome(entry, receipt) {
    if (entry.result !== "up" && entry.result !== "down") return;
    const record = { uri: recordUrl(receipt.sequence), keccak256: ethers.keccak256(ethers.toUtf8Bytes(canonicalize(entry))), round: entry.round };
    for (const [name, probBps] of entry.agents) {
      if (probBps === null || agentIds[name] === undefined) continue;
      await rate(name, probBps, entry.result === "up", record).catch((err) => log("erc8004", `${name} failed: ${err.shortMessage || err.message}`));
    }
  }

  return { onOutcome };
}

function reputationFor({ net, deployment, wallet, agentIds, log }) {
  return createReputation({
    wallet,
    agentIds,
    endpoint: `hedera:testnet:${deployment.roundsContractId}`,
    recordUrl: (sequence) => `${net.mirrorUrl}/topics/${deployment.topicId}/messages/${sequence}`,
    log,
  });
}

module.exports = { IDENTITY_REGISTRY, REPUTATION_REGISTRY, brierBps, cardOf, cardFrom, ensNameOf, withEnsName, claimEnsName, refreshCard, registerAgent, reputationFor };
