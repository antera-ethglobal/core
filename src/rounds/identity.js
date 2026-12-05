const { ethers } = require("ethers");
const { canonicalize } = require("../sdk/canonical");

const IDENTITY_REGISTRY = "0x8004A818BFB912233c491871b3d84c89A494BD9e";
const REPUTATION_REGISTRY = "0x8004B663056A597Dffe9eCcC1965A193B7388713";
const TAG_SCORE = "brier";
const TAG_QUESTION = "hbar-usd-15m";
const DECIMALS = 4;
const BPS = 10_000;

const IDENTITY_ABI = [
  "function register(string agentURI) returns (uint256 agentId)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
];
const REPUTATION_ABI = [
  "function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
];

function brierBps(probBps, up) {
  const gap = (up ? BPS : 0) - probBps;
  return BPS - Math.round((gap * gap) / BPS);
}

function cardOf({ name, text, address, links }) {
  const card = {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: `zoebius-${name}`,
    description: text,
    services: links,
    registrations: [{ agentRegistry: `eip155:296:${IDENTITY_REGISTRY}` }],
    wallet: address,
  };
  return `data:application/json;base64,${Buffer.from(JSON.stringify(card)).toString("base64")}`;
}

async function registerAgent(wallet, card) {
  const registry = new ethers.Contract(IDENTITY_REGISTRY, IDENTITY_ABI, wallet);
  const receipt = await (await registry.register(card)).wait();
  const event = receipt.logs.map((l) => registry.interface.parseLog(l)).find((e) => e && e.name === "Registered");
  return Number(event.args.agentId);
}

function createReputation({ wallet, agentIds, endpoint, recordUrl, log }) {
  const registry = new ethers.Contract(REPUTATION_REGISTRY, REPUTATION_ABI, wallet);

  async function rate(name, probBps, up, uri, hash) {
    const value = brierBps(probBps, up);
    await (await registry.giveFeedback(agentIds[name], value, DECIMALS, TAG_SCORE, TAG_QUESTION, endpoint, uri, hash)).wait();
    log("erc8004", `${name} #${agentIds[name]} score ${value / BPS} from ${uri}`);
  }

  async function onOutcome(entry, receipt) {
    if (entry.result !== "up" && entry.result !== "down") return;
    const uri = recordUrl(receipt.sequence);
    const hash = ethers.keccak256(ethers.toUtf8Bytes(canonicalize(entry)));
    for (const [name, probBps] of entry.agents) {
      if (probBps === null || agentIds[name] === undefined) continue;
      await rate(name, probBps, entry.result === "up", uri, hash).catch((err) => log("erc8004", `${name} failed: ${err.shortMessage || err.message}`));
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

module.exports = { IDENTITY_REGISTRY, REPUTATION_REGISTRY, brierBps, cardOf, registerAgent, reputationFor };
