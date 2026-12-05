const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const { registrationKey, agentContext, statusOf, signConsent, consentSigner, consentRecords, HEDERA_TESTNET_COIN_TYPE, HBAR_ON_HEDERA_TESTNET } = require("../src/rounds/names");

const REGISTRY_7930 = "0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e";
const NAME = "trend.antera.eth";
const NEXT_YEAR = Math.floor(Date.now() / 1000) + 365 * 86_400;

describe("ENS names for the agent fleet", () => {
  it("builds the registry link key and the Hedera testnet identifiers", () => {
    assert.equal(registrationKey(REGISTRY_7930, 375), `agent-registration[${REGISTRY_7930}][375]`);
    assert.equal(HEDERA_TESTNET_COIN_TYPE, 2147483944);
    assert.equal(HBAR_ON_HEDERA_TESTNET, "0x0001000002012800");
  });

  it("writes the agent description as JSON that points at the registry link record", () => {
    const context = JSON.parse(agentContext({ label: "trend", text: "Follows the trend.", contractId: "0.0.1", bondHbar: 2, registry7930: REGISTRY_7930, agentId: 375 }));
    assert.deepEqual(context, { name: "trend", description: "Follows the trend.", plays: "hedera:testnet:0.0.1", bondHbar: 2, registration: registrationKey(REGISTRY_7930, 375), status: "active" });
  });

  it("marks an agent pruned only once it has joined and fallen below the cut-off", () => {
    assert.equal(statusOf({ joined: true, reputation: 2_241n }, 2_000n), "active");
    assert.equal(statusOf({ joined: true, reputation: 1_999n }, 2_000n), "pruned");
    assert.equal(statusOf({ joined: false, reputation: 0n }, 2_000n), "active");
  });

  it("signs an owned-account consent that only verifies for the same name and account", async () => {
    const agent = ethers.Wallet.createRandom();
    const consent = await signConsent(agent, NAME, NEXT_YEAR);
    assert.equal(consentSigner(consent), agent.address);
    assert.notEqual(consentSigner({ ...consent, name: "meanrev.antera.eth" }), agent.address);
    assert.notEqual(consentSigner({ ...consent, expiresAt: NEXT_YEAR + 1 }), agent.address);
  });

  it("turns a valid consent into the account list and its proof, and refuses a wrong or expired one", async () => {
    const agent = ethers.Wallet.createRandom();
    const consent = await signConsent(agent, NAME, NEXT_YEAR);
    const [list, proof] = consentRecords(NAME, agent.address, consent);
    const coder = ethers.AbiCoder.defaultAbiCoder();
    assert.equal(list.key, "accounts[296]");
    assert.equal(coder.decode(["address"], list.value)[0], agent.address);
    assert.equal(proof.key, `accounts[296][${agent.address.toLowerCase()}]`);
    const [expiresAt, signature] = coder.decode(["uint256", "bytes"], proof.value);
    assert.equal(Number(expiresAt), NEXT_YEAR);
    assert.equal(signature, consent.signature);

    assert.throws(() => consentRecords(NAME, ethers.Wallet.createRandom().address, consent), /not signed by/);
    assert.throws(() => consentRecords("vol.antera.eth", agent.address, consent), /not signed by/);
    assert.throws(() => consentRecords(NAME, agent.address, consent, NEXT_YEAR), /expired/);
  });
});
