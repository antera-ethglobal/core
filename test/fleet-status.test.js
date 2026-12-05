const assert = require("node:assert/strict");
const { withStatus } = require("../src/rounds/names");
const { createStatusSync, fleetStatus } = require("../src/rounds/fleetStatus");

const PARENT = "antera.eth";
const ROSTER = [{ name: "trend" }, { name: "meanrev" }, { name: "basis" }, { name: "echo" }];
const PRUNE_BELOW = 2000n;

function fakeFleet({ failOn } = {}) {
  const onEns = {
    trend: { address: "0xA1", status: "active" },
    meanrev: { address: "0xB2", status: "active" },
    echo: { address: "0xC3", status: "pruned" },
  };
  const onContract = {
    "0xA1": { joined: true, reputation: 1999n },
    "0xB2": { joined: true, reputation: 6695n },
    "0xC3": { joined: true, reputation: 1500n },
  };
  const written = [];
  const names = {
    written,
    readAddress: async (name) => {
      const record = onEns[name.split(".")[0]];
      if (!record) throw new Error("no address");
      return record.address;
    },
    setStatus: async (label, status) => {
      if (label === failOn) throw new Error("the resolver refused");
      if (onEns[label].status === status) return { name: `${label}.${PARENT}`, changed: false };
      onEns[label].status = status;
      written.push(`${label}=${status}`);
      return { name: `${label}.${PARENT}`, changed: true, hash: "0xhash" };
    },
  };
  const rounds = { agents: async (address) => onContract[address] };
  return { names, rounds, onEns };
}

describe("agent status on ENS follows the contract", () => {
  it("rewrites only the status in the agent's context", () => {
    const context = JSON.stringify({ name: "trend", bondHbar: 2, status: "active" });
    assert.equal(withStatus(context, "active"), null);
    assert.equal(withStatus(context, "pruned"), JSON.stringify({ name: "trend", bondHbar: 2, status: "pruned" }));
    assert.equal(withStatus("", "pruned"), null);
    assert.equal(withStatus("Follows the trend.", "pruned"), null);
  });

  it("marks an agent pruned once its reputation is under the cut-off, and leaves the rest alone", async () => {
    const lines = [];
    const { names, rounds } = fakeFleet();
    const status = createStatusSync({ names, parent: PARENT, rounds, pruneBelow: PRUNE_BELOW, roster: ROSTER, log: (who, msg) => lines.push(msg) });
    assert.deepEqual(await status.sync(), ["trend"]);
    assert.deepEqual(names.written, ["trend=pruned"]);
    assert.match(lines.join("\n"), /trend\.antera\.eth is now pruned 0xhash/);
    assert.deepEqual(await status.sync(), []);
    assert.deepEqual(names.written, ["trend=pruned"]);
  });

  it("reports a failed write without throwing, and does not run twice at once", async () => {
    const lines = [];
    const { names, rounds } = fakeFleet({ failOn: "trend" });
    const status = createStatusSync({ names, parent: PARENT, rounds, pruneBelow: PRUNE_BELOW, roster: ROSTER, log: (who, msg) => lines.push(msg) });
    const [first, second] = await Promise.all([status.sync(), status.sync()]);
    assert.deepEqual([first, second], [[], []]);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /status not synced: the resolver refused/);
  });

  it("stays off without a Sepolia key, when ENS is switched off, or without a readable ENS deployment", async () => {
    const lines = [];
    const off = (file, env) => fleetStatus({ file, rounds: {}, pruneBelow: PRUNE_BELOW, roster: ROSTER, log: (who, msg) => lines.push(msg), env });
    assert.deepEqual(await off(__filename, {}).sync(), []);
    assert.deepEqual(lines, []);
    assert.deepEqual(await off(__filename, { SEPOLIA_OPERATOR_KEY: "0x01" }).sync(), []);
    assert.match(lines[0], /status sync is off/);
    assert.deepEqual(await off(__filename, { ROSTER_SOURCE: "code", SEPOLIA_OPERATOR_KEY: "0x01" }).sync(), []);
    assert.deepEqual(await off(`${__filename}.missing`, { SEPOLIA_OPERATOR_KEY: "0x01" }).sync(), []);
  });
});
