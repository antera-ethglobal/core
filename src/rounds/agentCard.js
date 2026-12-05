const { ethers } = require("ethers");

const CARD_TYPE = "https://eips.ethereum.org/EIPS/eip-8004#registration-v1";
const ENS_SERVICE = "ENS";
const ENS_VERSION = "v1";
const SUPPORTED_TRUST = ["reputation", "crypto-economic"];
const IMAGE = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>').toString("base64")}`;

const uriOf = (json) => `data:application/json;base64,${Buffer.from(JSON.stringify(json)).toString("base64")}`;
const cardFrom = (uri) => JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString("utf8"));
const ensNameOf = (card) => (card.services || []).find((s) => s.name === ENS_SERVICE)?.endpoint || null;
const registryId = (registry) => `eip155:296:${registry}`;

const ensService = (endpoint) => ({ name: ENS_SERVICE, endpoint, version: ENS_VERSION });

function withEnsName(card, ensName) {
  const others = (card.services || []).filter((s) => s.name !== ENS_SERVICE);
  return { ...card, services: [...others, ensService(ensName)] };
}

function completeCard(card, { agentId, registry }) {
  const services = (card.services || []).map((s) => (s.name === ENS_SERVICE ? ensService(s.endpoint) : s));
  return {
    ...card,
    image: card.image || IMAGE,
    services,
    active: card.active ?? true,
    supportedTrust: SUPPORTED_TRUST,
    registrations: [{ agentId, agentRegistry: registryId(registry) }],
  };
}

function newCard({ name, text, address, links, ensName, registry }) {
  const card = {
    type: CARD_TYPE,
    name: `zoebius-${name}`,
    description: text,
    image: IMAGE,
    services: links,
    active: true,
    supportedTrust: SUPPORTED_TRUST,
    registrations: [{ agentRegistry: registryId(registry) }],
    wallet: address,
  };
  return ensName ? withEnsName(card, ensName) : card;
}

function feedbackFile({ registry, agentId, clientAddress, value, valueDecimals, createdAt, tag1, tag2, endpoint, record }) {
  const text = JSON.stringify({
    agentRegistry: registryId(registry),
    agentId,
    clientAddress: `eip155:296:${clientAddress}`,
    createdAt,
    value,
    valueDecimals,
    tag1,
    tag2,
    endpoint,
    record,
  });
  return {
    uri: `data:application/json;base64,${Buffer.from(text).toString("base64")}`,
    hash: ethers.keccak256(ethers.toUtf8Bytes(text)),
  };
}

module.exports = { uriOf, cardFrom, ensNameOf, withEnsName, completeCard, newCard, feedbackFile };
