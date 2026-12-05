const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const { createAgent, PHASE } = require("../src/rounds/agent");

const PRUNE_BELOW = 2000n;
const STATUS = { roundId: 13n, phase: BigInt(PHASE.Open), commitEnd: 1_000n, revealEnd: 1_180n };

function fakeRounds(reputation) {
  const sent = [];
  const contract = { commit: async () => (sent.push("commit"), { wait: async () => ({ hash: "0xcommit" }) }) };
  return {
    sent,
    target: ethers.ZeroAddress,
    connect: () => contract,
    agents: async () => ({ joined: true, reputation }),
    pending: async () => 0n,
    entryOf: async () => ({ bond: 0n, revealed: false }),
    commitmentOf: async () => ethers.ZeroHash,
  };
}

function agentOn(rounds, lines, pruneBelow) {
  return createAgent({
    name: "trend",
    wallet: ethers.Wallet.createRandom(),
    rounds,
    bondHbar: 2,
    forecast: async () => ({ probBps: 4_000, rationale: "test" }),
    weibarsPerUnit: 10_000_000_000n,
    log: (who, msg) => lines.push(msg),
    publish: async () => {},
    pruneBelow,
  });
}

describe("a pruned agent in the runner", () => {
  it("stops sending forecasts the contract would refuse, and says so once", async () => {
    const lines = [];
    const rounds = fakeRounds(1_999n);
    const agent = agentOn(rounds, lines, PRUNE_BELOW);
    await agent.tick(STATUS, 500, {});
    await agent.tick(STATUS, 515, {});
    assert.deepEqual(rounds.sent, []);
    assert.deepEqual(lines, ["pruned on the contract: sitting out"]);
  });

  it("keeps forecasting at the cut-off and above, and when no cut-off is given", async () => {
    for (const [reputation, pruneBelow] of [[2_000n, PRUNE_BELOW], [5_000n, PRUNE_BELOW], [1_000n, undefined]]) {
      const rounds = fakeRounds(reputation);
      await agentOn(rounds, [], pruneBelow).tick(STATUS, 500, {});
      assert.deepEqual(rounds.sent, ["commit"]);
    }
  });
});
