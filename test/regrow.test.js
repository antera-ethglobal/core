const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const forecasters = require("../src/rounds/forecasters");
const { basis } = require("../src/rounds/basis");
const { STRATEGIES, strategyOf, SPREAD } = require("../src/rounds/strategies");
const { agentContext, consentSigner } = require("../src/rounds/names");
const { regrownFrom, regrownSeats } = require("../src/rounds/fleetRoster");
const { createRegrow, autoRegrow, fleetFacts, planRegrow, pickParent, childLabel, fundingFor, hederaChain } = require("../src/rounds/regrow");

const PARENT = "antera.eth";
const REGISTRY_7930 = "0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e";
const CONTEXT = { prices: [0.0451, 0.0449, 0.0452, 0.0455, 0.0453, 0.0457, 0.0456, 0.0459, 0.0461], lastConsensusBps: 5373, market: { gap: 0.0046, ageSec: 240 } };
const KEY = `0x${"11".repeat(32)}`;
const ADDRESS = new ethers.Wallet(KEY).address;

const agent = (label, reputation, extra = {}) => ({
  label,
  name: `${label}.${PARENT}`,
  address: `0x${label.length.toString(16).padStart(40, "a")}`,
  strategy: strategyOf(label) ? label : null,
  params: strategyOf(label) ? STRATEGIES[label].defaults : null,
  generation: 1,
  bondHbar: 2,
  text: `${label} text.`,
  replaces: null,
  reputation,
  pruned: reputation < 2000,
  active: reputation >= 2000,
  ...extra,
});
const FLEET = [agent("trend", 1900), agent("meanrev", 6695), agent("basis", 7100), agent("llm", 9000), agent("judge", 6320)];

function memory(initial) {
  let value = structuredClone(initial);
  return { read: () => structuredClone(value), write: (next) => (value = structuredClone(next)) };
}

function world({ failAt, fleet = FLEET } = {}) {
  const calls = [];
  const lines = [];
  let broken = failAt;
  const step = (name, result) => {
    calls.push(name);
    if (broken === name) {
      broken = null;
      throw new Error(`${name} failed`);
    }
    return result;
  };
  const store = {
    accounts: memory({ quant: { id: "0.0.1", key: `0x${"22".repeat(32)}` } }),
    journal: memory({}),
    identity: memory({ agents: { trend: 375 }, identityRegistry: "0x8004" }),
    ens: memory({ parent: PARENT, agents: { trend: { name: `trend.${PARENT}` } } }),
    consents: memory({}),
  };
  const ensured = [];
  const regrow = createRegrow({
    log: (who, msg) => lines.push(`${who} ${msg}`),
    store,
    chain: {
      round: async () => 13,
      findAccount: async () => null,
      createAccount: async ({ fundHbar }) => step("createAccount", `0.0.${9000 + Math.floor(fundHbar)}`),
      findIdentity: async () => null,
      register: async ({ card }) => step("register", card.length > 0 ? 409 : 0),
      publish: async (entry) => step("publish", { sequence: 61, entry }),
    },
    names: {
      ensureAgent: async (input) => {
        step("ensureAgent");
        ensured.push(input);
        return { name: `${input.label}.${PARENT}`, sent: [] };
      },
    },
    parent: PARENT,
    contractId: "0.0.11739184",
    registry7930: REGISTRY_7930,
    cardFor: ({ label, ensName }) => `card:${label}:${ensName}`,
    facts: async () => fleet,
    defaults: { bondHbar: 1 },
    endpointFor: (label) => `https://site.example/fleet/?name=${label}`,
    newKey: () => step("newKey", KEY),
    now: () => 1_796_500_000,
  });
  return { regrow, store, calls, lines, ensured };
}

describe("regrowing the fleet", () => {
  it("keeps every forecaster's output unchanged with its default parameters", () => {
    assert.deepEqual(forecasters.trend(CONTEXT), { probBps: 9000, rationale: "last 8 updates moved 2.67%; I follow the move" });
    assert.deepEqual(forecasters.meanrev(CONTEXT), { probBps: 3355, rationale: "last 3 updates moved 1.10%; I bet it snaps back" });
    assert.deepEqual(forecasters.vol(CONTEXT), { probBps: 5065, rationale: "volatility 0.51% per update; I stay near 50%" });
    assert.deepEqual(forecasters.echo(CONTEXT), { probBps: 5970, rationale: "last round the group said 54%; I repeat it louder" });
    assert.equal(basis(CONTEXT).probBps, 6150);
    for (const key of ["trend", "meanrev", "vol", "echo"]) {
      assert.deepEqual(STRATEGIES[key].make()(CONTEXT), forecasters[key](CONTEXT));
      assert.deepEqual(STRATEGIES[key].make({ span: "8", gain: -1, cap: Infinity })(CONTEXT), forecasters[key](CONTEXT));
    }
    assert.deepEqual(STRATEGIES.basis.make()(CONTEXT), basis(CONTEXT));
    assert.equal(strategyOf("constructor"), null);
    assert.equal(strategyOf("llm"), null);
  });

  it("builds a forecaster that follows its own parameters", () => {
    assert.equal(STRATEGIES.basis.make({ k: 10, deadband: 0 })(CONTEXT).probBps, 5460);
    assert.equal(STRATEGIES.basis.make({ k: 10, deadband: 0.01 })(CONTEXT).probBps, 5000);
    assert.match(STRATEGIES.trend.make({ span: 3.2, gain: 200_000 })(CONTEXT).rationale, /^last 3 updates/);
    assert.match(STRATEGIES.trend.make({ span: 99, gain: 200_000 })(CONTEXT).rationale, /^last 12 updates/);
  });

  it("mutates parameters the same way for the same seed, within the spread", () => {
    assert.deepEqual(STRATEGIES.basis.mutate(undefined, "trend:13"), { params: { k: 20.99, deadband: 0 }, mutation: { k: { from: 25, to: 20.99 } } });
    assert.deepEqual(STRATEGIES.vol.mutate(undefined, "trend:13"), STRATEGIES.vol.mutate(STRATEGIES.vol.defaults, "trend:13"));
    assert.notDeepEqual(STRATEGIES.basis.mutate(undefined, "trend:13"), STRATEGIES.basis.mutate(undefined, "trend:14"));
    for (let seed = 0; seed < 200; seed += 1) {
      for (const [key, strategy] of Object.entries(STRATEGIES)) {
        const { params, mutation } = strategy.mutate(undefined, `${key}:${seed}`);
        for (const [name, before] of Object.entries(strategy.defaults)) {
          if (name === "span") {
            assert.ok(Number.isInteger(params.span) && params.span >= 2 && params.span <= 12 && params.span !== before);
          } else {
            assert.ok(Math.abs(params[name] - before) <= Math.abs(before) * SPREAD * 1.001, `${key}.${name} ${before} -> ${params[name]}`);
          }
          if (params[name] !== before) assert.deepEqual(mutation[name], { from: before, to: params[name] });
        }
      }
    }
  });

  it("writes the lineage into the agent's ENS record only when there is one", () => {
    const base = { label: "trend", text: "Follows the trend.", contractId: "0.0.11739184", bondHbar: 2, registry7930: REGISTRY_7930, agentId: 375 };
    assert.equal(
      agentContext(base),
      `{"name":"trend","description":"Follows the trend.","plays":"hedera:testnet:0.0.11739184","bondHbar":2,"registration":"agent-registration[${REGISTRY_7930}][375]","status":"active"}`,
    );
    const child = JSON.parse(agentContext({ ...base, label: "basis-g2", strategy: "basis", params: { k: 20.99, deadband: 0 }, parent: "basis.antera.eth", generation: 2, replaces: "trend.antera.eth" }));
    assert.deepEqual(Object.keys(child), ["name", "description", "plays", "bondHbar", "registration", "status", "strategy", "params", "parent", "generation", "replaces"]);
    assert.deepEqual(child.params, { k: 20.99, deadband: 0 });
  });

  it("regrows from the best active agent that has parameters", () => {
    assert.equal(pickParent(FLEET, "trend").label, "basis");
    assert.equal(pickParent([...FLEET, agent("vol", 7100)], "trend").label, "basis");
    assert.equal(pickParent(FLEET, "basis").label, "meanrev");
    assert.equal(pickParent([agent("llm", 9000), agent("trend", 1000)], "trend"), null);
    assert.equal(childLabel("basis", 2, new Set()), "basis-g2");
    assert.equal(childLabel("basis", 2, new Set(["basis-g2", "basis-g2b"])), "basis-g2c");
    assert.equal(fundingFor(1), 7.5);
    assert.equal(fundingFor(2), 8.5);
  });

  it("plans the child, its name and its parameters from the replaced agent and the round", () => {
    const plan = planRegrow({ fleet: FLEET, replaced: "trend", round: 13, bondHbar: 1 });
    assert.deepEqual(plan, {
      round: 13,
      replaced: "trend",
      parent: "basis",
      child: "basis-g2",
      strategy: "basis",
      generation: 2,
      params: { k: 27.97, deadband: 0 },
      mutation: { k: { from: 25, to: 27.97 } },
      bondHbar: 1,
      fundHbar: 7.5,
      text: "basis text. Regrown from basis with changed parameters.",
    });
    const grown = [...FLEET, agent("basis-g2", 8000, { strategy: "basis", params: plan.params, generation: 2 })];
    const next = planRegrow({ fleet: grown, replaced: "trend", round: 20 });
    assert.equal(next.child, "basis-g3");
    assert.equal(next.parent, "basis-g2");
    assert.equal(next.bondHbar, 2);
    assert.deepEqual(planRegrow({ fleet: FLEET, replaced: "trend", round: 99, bondHbar: 1 }).params, plan.params);
    assert.match(next.text, /^basis text\. Regrown from basis-g2/);
    assert.throws(() => planRegrow({ fleet: FLEET, replaced: "nobody", round: 13 }), /not a named agent/);
  });

  it("reads who is pruned and what each agent runs from ENS and the contract", async () => {
    const records = {
      "trend.antera.eth": { address: "0xA1", context: { status: "active" } },
      "llm.antera.eth": { address: "0xA2", context: { status: "active" } },
      "basis-g2.antera.eth": { address: "0xA3", context: { status: "active", strategy: "basis", params: { k: 31, deadband: "x" }, generation: 2, bondHbar: 1, description: "child", replaces: "trend.antera.eth" } },
      "odd.antera.eth": { address: "0xA4", context: { status: "active", strategy: "constructor" } },
    };
    const names = {
      exists: async (name) => Boolean(records[name]),
      readText: async (name) => JSON.stringify(records[name].context),
      readAddress: async (name) => records[name].address,
    };
    const seats = { "0xA1": { joined: true, reputation: 1999n }, "0xA2": { joined: true, reputation: 6244n }, "0xA3": { joined: false, reputation: 0n }, "0xA4": { joined: true, reputation: 5000n } };
    const roster = [{ name: "trend", bondHbar: 2, text: "t" }, { name: "llm", bondHbar: 2, text: "l" }, { name: "vol", bondHbar: 1, text: "v" }];
    const facts = await fleetFacts({ names, parent: PARENT, rounds: { agents: async (a) => seats[a] }, pruneBelow: 2000n, roster, labels: ["basis-g2", "odd", "quant", "trend", "basis-g2"] });
    assert.deepEqual(facts.map((f) => [f.label, f.strategy, f.generation, f.pruned, f.active]), [
      ["trend", "trend", 1, true, false],
      ["llm", null, 1, false, true],
      ["basis-g2", "basis", 2, false, true],
      ["odd", null, 1, false, true],
    ]);
    assert.deepEqual(facts[2].params, { k: 31, deadband: 0 });
    assert.equal(facts[2].replaces, "trend.antera.eth");
    assert.deepEqual(facts[0].params, STRATEGIES.trend.defaults);
  });

  it("shows the plan and sends nothing on a dry run", async () => {
    const { regrow, store, calls } = world();
    const result = await regrow.run({ dryRun: true });
    assert.equal(result.plan.child, "basis-g2");
    assert.equal(result.allowed, true);
    assert.equal(result.steps.length, 4);
    assert.equal(result.estimate.operatorHbar, 8.62);
    assert.deepEqual(calls, []);
    assert.deepEqual(store.journal.read(), {});
    assert.deepEqual(Object.keys(store.accounts.read()), ["quant"]);
  });

  it("creates the account, the registry entry, the ENS name and the HCS record once each", async () => {
    const { regrow, store, calls, lines, ensured } = world();
    const result = await regrow.run();
    assert.equal(result.done, true);
    assert.deepEqual(calls, ["newKey", "createAccount", "register", "ensureAgent", "publish"]);
    assert.equal(ensured[0].endpoint, "https://site.example/fleet/?name=basis-g2");
    assert.deepEqual(store.accounts.read()["basis-g2"], { id: "0.0.9007", key: KEY, evmAddress: ADDRESS.toLowerCase() });
    assert.deepEqual(store.identity.read(), { agents: { trend: 375, "basis-g2": 409 }, identityRegistry: "0x8004" });
    assert.deepEqual(store.ens.read().agents["basis-g2"], { name: "basis-g2.antera.eth", agentId: 409, address: ADDRESS });
    assert.equal(Object.keys(store.ens.read().agents).length, 2);
    const [sent] = ensured;
    assert.deepEqual([sent.label, sent.address, sent.agentId], ["basis-g2", ADDRESS, 409]);
    const context = JSON.parse(sent.context);
    assert.deepEqual([context.strategy, context.parent, context.generation, context.replaces, context.bondHbar, context.status], ["basis", "basis.antera.eth", 2, "trend.antera.eth", 1, "active"]);
    assert.deepEqual(context.params, { k: 27.97, deadband: 0 });
    assert.equal(consentSigner(sent.consent), ADDRESS);
    assert.equal(sent.consent.name, "basis-g2.antera.eth");
    assert.deepEqual(store.consents.read()["basis-g2"], sent.consent);
    const entry = store.journal.read().regrown["basis-g2"];
    assert.deepEqual([entry.account, entry.agentId, entry.name, entry.record, entry.done], ["0.0.9007", 409, "basis-g2.antera.eth", 61, true]);
    assert.ok(!lines.join("\n").includes(KEY.slice(2)));
    assert.ok(!JSON.stringify(store.journal.read()).includes(KEY.slice(2)));
    await assert.rejects(regrow.run({ replaced: "trend" }), /already replaced by basis-g2/);
    assert.deepEqual(await regrow.run(), { nothing: true });
    assert.equal(calls.length, 5);
  });

  for (const failAt of ["createAccount", "register", "ensureAgent", "publish"]) {
    it(`resumes after a failure at ${failAt} without repeating a finished step`, async () => {
      const { regrow, store, calls } = world({ failAt });
      await assert.rejects(regrow.run(), new RegExp(`${failAt} failed`));
      assert.equal(store.accounts.read()["basis-g2"].key, KEY);
      const dry = await regrow.run({ dryRun: true });
      assert.equal(dry.resumed, true);
      const result = await regrow.run();
      assert.equal(result.done, true);
      assert.equal(result.resumed, true);
      for (const name of ["newKey", "createAccount", "register", "ensureAgent", "publish"]) {
        assert.equal(calls.filter((c) => c === name).length, name === failAt ? 2 : 1, name);
      }
      assert.equal(store.journal.read().regrown["basis-g2"].done, true);
      assert.equal(Object.keys(store.journal.read().regrown).length, 1);
    });
  }

  it("refuses to regrow for an agent that is not pruned, unless forced", async () => {
    const healthy = [agent("trend", 2241), agent("meanrev", 6695), agent("basis", 7100)];
    const { regrow, calls, store } = world({ fleet: healthy });
    assert.deepEqual(await regrow.run(), { nothing: true });
    await assert.rejects(regrow.run({ replaced: "trend" }), /trend is not pruned on the contract, so nothing was sent/);
    await assert.rejects(regrow.run({ replaced: "ghost" }), /ghost has no name under antera\.eth/);
    assert.deepEqual(calls, []);
    assert.deepEqual(store.journal.read(), {});
    assert.equal((await regrow.run({ replaced: "trend", dryRun: true })).allowed, false);
    assert.equal((await regrow.run({ replaced: "trend", force: true })).done, true);
  });

  it("regrows on its own only when switched on, and at most as often as allowed", async () => {
    const lines = [];
    let runs = 0;
    const results = [{ nothing: true }, { done: true, plan: { child: "basis-g2", replaced: "trend" } }, { done: true, plan: { child: "basis-g3", replaced: "echo" } }];
    const build = () => ({ run: async () => results[runs++] });
    const auto = (env) => autoRegrow({ build, log: (who, msg) => lines.push(msg), env });
    assert.equal(await auto({}).afterOutcome(), null);
    assert.equal(await auto({ REGROW: "auto", REGROW_MAX: "0" }).afterOutcome(), null);
    assert.equal(runs, 0);
    const once = auto({ REGROW: "auto" });
    assert.equal(await once.afterOutcome(), null);
    const [first, second] = await Promise.all([once.afterOutcome(), once.afterOutcome()]);
    assert.deepEqual([first.child, second], ["basis-g2", null]);
    assert.equal(await once.afterOutcome(), null);
    assert.equal(runs, 2);
    assert.match(lines[0], /basis-g2 replaces trend; restart the runner to seat it/);
    const failing = autoRegrow({ build: () => { throw new Error("set SEPOLIA_OPERATOR_KEY in .env"); }, log: (who, msg) => lines.push(msg), env: { REGROW: "auto" } });
    assert.equal(await failing.afterOutcome(), null);
    assert.match(lines.at(-1), /nothing regrown: set SEPOLIA_OPERATOR_KEY/);
  });

  it("reuses an account or a registry entry that already exists on Hedera", async () => {
    const asked = [];
    const reply = (body, ok = true) => ({ ok, json: async () => body });
    const chain = hederaChain({
      net: { mirrorUrl: "https://mirror.test/api/v1" },
      rounds: { status: async () => ({ roundId: 13n }) },
      provider: { getBalance: async () => 0n },
      registryAddress: "0x8004",
      register: async () => 1,
      fetchImpl: async (url) => {
        asked.push(url);
        if (url.includes("/accounts/")) return url.endsWith(ADDRESS) ? reply({ account: "0.0.777" }) : reply({}, false);
        return reply({ logs: url.includes(ethers.zeroPadValue(ADDRESS, 32)) ? [{ topics: ["0x0", "0x0199"] }] : [] });
      },
      nowSec: () => 1_796_500_000,
      wait: async () => {},
    });
    assert.equal(await chain.round(), 13);
    assert.equal(await chain.findAccount(ADDRESS), "0.0.777");
    assert.equal(await chain.findAccount(`0x${"00".repeat(20)}`), null);
    assert.equal(await chain.findIdentity(ADDRESS), 409);
    assert.equal(await chain.findIdentity(`0x${"00".repeat(20)}`), null);
    assert.match(asked.at(-1), /timestamp=gte:1795981600&timestamp=lte:1796503600/);
    await assert.rejects(chain.register({ key: KEY, card: "card" }), /shows no balance/);
  });
});

describe("seating regrown agents from ENS", () => {
  const context = (extra) => JSON.stringify({ status: "active", bondHbar: 1, strategy: "basis", params: { k: 10, deadband: 0 }, ...extra });
  function fakeNames(records) {
    return {
      exists: async (name) => Boolean(records[name]),
      readText: async (name) => records[name].context,
      readAddress: async (name) => records[name].address,
    };
  }
  const candidates = ["basis-g2", "stale", "wrongkey", "cut", "odd", "rich", "late"].map((role, i) => ({ role, address: `0xC${i}` }));
  const records = {
    "basis-g2.antera.eth": { address: "0xC0", context: context() },
    "wrongkey.antera.eth": { address: "0xFF", context: context() },
    "cut.antera.eth": { address: "0xC3", context: context({ status: "pruned" }) },
    "odd.antera.eth": { address: "0xC4", context: context({ strategy: "constructor" }) },
    "rich.antera.eth": { address: "0xC5", context: context({ bondHbar: 500 }) },
    "late.antera.eth": { address: "0xC6", context: context({ strategy: "trend", params: { span: 5 } }) },
  };

  it("seats only names that are active, point at the local key and name a known strategy", async () => {
    const lines = [];
    const seats = await regrownFrom({ names: fakeNames(records), parent: PARENT, candidates, room: 1, log: (who, msg) => lines.push(msg) });
    assert.deepEqual(seats.map((s) => [s.name, s.account, s.bondHbar, s.strategy]), [["basis-g2", "basis-g2", 1, "basis"]]);
    assert.equal(seats[0].forecast(CONTEXT).probBps, 5460);
    const said = lines.join("\n");
    assert.doesNotMatch(said, /stale/);
    assert.match(said, /wrongkey has another account on its ENS name, left out/);
    assert.match(said, /cut is pruned on ENS, left out/);
    assert.match(said, /odd names no known strategy on ENS, left out/);
    assert.match(said, /rich has no usable bond on ENS, left out/);
    assert.match(said, /late finds no free seat, left out/);
    assert.match(lines.at(-1), /regrown agents from antera\.eth: basis-g2 \(basis\)/);
    const roomy = await regrownFrom({ names: fakeNames(records), parent: PARENT, candidates, room: 2, log: () => {} });
    assert.deepEqual(roomy.map((s) => s.name), ["basis-g2", "late"]);
    assert.match(roomy[1].forecast(CONTEXT).rationale, /^last 5 updates/);
  });

  it("seats nobody when ENS is off, there is no spare account, or ENS cannot be read", async () => {
    const lines = [];
    const log = (who, msg) => lines.push(msg);
    const accounts = { quant: { id: "0.0.1", key: KEY }, "basis-g2": { id: "0.0.2", key: KEY }, half: { key: KEY }, broken: { id: "0.0.3", key: "nonsense" } };
    assert.deepEqual(await regrownSeats({ file: __filename, accounts, taken: ["quant"], room: 2, log, env: { ROSTER_SOURCE: "code" } }), []);
    assert.deepEqual(await regrownSeats({ file: `${__filename}.missing`, accounts, taken: ["quant"], room: 2, log, env: {} }), []);
    assert.deepEqual(await regrownSeats({ file: __filename, accounts, taken: ["quant", "basis-g2"], room: 2, log, env: {} }), []);
    assert.deepEqual(lines, []);
    assert.deepEqual(await regrownSeats({ file: __filename, accounts, taken: ["quant"], room: 2, log, env: {} }), []);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /could not read regrown agents .*; none seated/);
  });
});
