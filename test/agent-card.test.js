const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const { cardFrom, ensNameOf, completeCard, feedbackFile } = require("../src/rounds/agentCard");
const { IDENTITY_REGISTRY, cardOf } = require("../src/rounds/identity");

const REGISTRY = `eip155:296:${IDENTITY_REGISTRY}`;
const bodyOf = (uri) => Buffer.from(uri.split(",")[1], "base64").toString("utf8");

describe("ERC-8004 agent card and feedback file", () => {
  it("gives a new card the fields the spec asks for", () => {
    const card = cardFrom(cardOf({ name: "trend", text: "x", address: ethers.ZeroAddress, links: [], ensName: "trend.antera.eth" }));
    assert.ok(card.image.startsWith("data:image/svg+xml;base64,"));
    assert.equal(card.active, true);
    assert.deepEqual(card.supportedTrust, ["reputation", "crypto-economic"]);
    assert.deepEqual(card.services, [{ name: "ENS", endpoint: "trend.antera.eth", version: "v1" }]);
    assert.deepEqual(card.registrations, [{ agentRegistry: REGISTRY }]);
  });

  it("completes an older card once, keeping what it already says", () => {
    const old = { name: "zoebius-trend", services: [{ name: "log", endpoint: "u" }, { name: "ENS", endpoint: "trend.antera.eth" }], wallet: "w" };
    const done = completeCard(old, { agentId: 375, registry: IDENTITY_REGISTRY });
    assert.deepEqual(done.registrations, [{ agentId: 375, agentRegistry: REGISTRY }]);
    assert.equal(ensNameOf(done), "trend.antera.eth");
    assert.deepEqual(done.services[0], { name: "log", endpoint: "u" });
    assert.equal(done.wallet, "w");
    assert.equal(JSON.stringify(completeCard(done, { agentId: 375, registry: IDENTITY_REGISTRY })), JSON.stringify(done));
  });

  it("hashes exactly the content its address carries", () => {
    const record = { uri: "https://example.org/messages/1", keccak256: ethers.ZeroHash, round: 1 };
    const { uri, hash } = feedbackFile({ registry: IDENTITY_REGISTRY, agentId: 375, clientAddress: ethers.ZeroAddress, value: 7500, valueDecimals: 4, createdAt: "2026-12-06T00:00:00.000Z", tag1: "brier", tag2: "q", endpoint: "e", record });
    assert.equal(hash, ethers.keccak256(ethers.toUtf8Bytes(bodyOf(uri))));
    const file = JSON.parse(bodyOf(uri));
    assert.equal(file.agentRegistry, REGISTRY);
    assert.equal(file.clientAddress, `eip155:296:${ethers.ZeroAddress}`);
    assert.deepEqual([file.agentId, file.value, file.valueDecimals, file.createdAt], [375, 7500, 4, "2026-12-06T00:00:00.000Z"]);
    assert.deepEqual(file.record, record);
  });
});
