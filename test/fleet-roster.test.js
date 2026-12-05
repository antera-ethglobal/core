const assert = require("node:assert/strict");
const { activeNames, fleetNames } = require("../src/rounds/fleetRoster");

const PARENT = "antera.eth";
const ROSTER = [{ name: "trend" }, { name: "basis" }, { name: "echo" }, { name: "vol" }, { name: "llm" }];
const WALLETS = { trend: "0xA1", basis: "0xB2", echo: "0xC3", vol: "0xD4" };

function fakeNames() {
  const records = {
    "trend.antera.eth": { status: "active", address: "0xA1" },
    "echo.antera.eth": { status: "pruned", address: "0xC3" },
    "vol.antera.eth": { status: "active", address: "0xFF" },
    "llm.antera.eth": { status: "active", address: "0xE5" },
  };
  const asked = [];
  return {
    asked,
    exists: async (name) => asked.push(name) && Boolean(records[name]),
    readText: async (name) => JSON.stringify({ status: records[name].status }),
    readAddress: async (name) => records[name].address,
  };
}

describe("runner roster from ENS", () => {
  it("keeps only agents whose name exists, is active and points at the local key", async () => {
    const lines = [];
    const names = fakeNames();
    const active = await activeNames({ names, parent: PARENT, roster: ROSTER, addressOf: (m) => WALLETS[m.name] || null, log: (who, msg) => lines.push(msg) });
    assert.deepEqual([...active], ["trend"]);
    assert.deepEqual(names.asked, ["trend.antera.eth", "basis.antera.eth", "echo.antera.eth", "vol.antera.eth"]);
    assert.match(lines.join("\n"), /basis has no ENS name/);
    assert.match(lines.join("\n"), /echo is pruned on ENS/);
    assert.match(lines.join("\n"), /vol has another account on its ENS name/);
    assert.match(lines.at(-1), /roster from antera\.eth: trend/);
  });

  it("uses the built-in roster when told to, or when there is no ENS deployment", async () => {
    const quiet = () => {};
    assert.equal(await fleetNames({ file: __filename, roster: ROSTER, addressOf: () => null, log: quiet, env: { ROSTER_SOURCE: "code" } }), null);
    assert.equal(await fleetNames({ file: `${__filename}.missing`, roster: ROSTER, addressOf: () => null, log: quiet, env: {} }), null);
  });
});
