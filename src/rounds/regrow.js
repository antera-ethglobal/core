const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { AccountCreateTransaction, Hbar, PrivateKey } = require("@hiero-ledger/sdk");
const { buildHederaSdkClient, createHederaAuditBus } = require("../adapters/hedera/auditBus");
const { strategyOf } = require("./strategies");
const { IDENTITY_REGISTRY, cardOf, registerAgent } = require("./identity");
const { agentPage, createNames, sepoliaProvider, sepoliaWallet, statusOf, agentContext, signConsent, CONTEXT_KEY, HEDERA_TESTNET_COIN_TYPE } = require("./names");

const FEES_HBAR = { create: 1.1, register: 2.7, join: 0.2, round: 0.45, record: 0.02 };
const ROUNDS_FUNDED = 3;
const CLAIM_AT_HBAR = 2;
const LOSING_PAYOUT = 0.9;
const CONSENT_VALID_SEC = 365 * 86_400;
const CONSENT_RENEW_SEC = 30 * 86_400;
const SUFFIXES = "bcdefghijklmnopqrstuvwxyz";
const REGISTERED_TOPIC = ethers.id("Registered(uint256,string,address)");
const LOOKBACK_SEC = 6 * 86_400;
const FUNDED_TRIES = 15;
const FUNDED_WAIT_MS = 2_000;

function contextOf(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function factOf({ names, parent, rounds, pruneBelow }, member) {
  const name = `${member.label}.${parent}`;
  if (!(await names.exists(name))) return null;
  const [text, address] = await Promise.all([names.readText(name, CONTEXT_KEY), names.readAddress(name, HEDERA_TESTNET_COIN_TYPE).catch(() => null)]);
  if (!address) return null;
  const context = contextOf(text);
  const seat = await rounds.agents(address);
  const pruned = statusOf(seat, pruneBelow) === "pruned";
  const key = member.roster ? member.label : context.strategy;
  const known = strategyOf(key);
  return {
    label: member.label,
    name,
    address,
    strategy: known ? key : null,
    params: known ? known.params(member.roster ? undefined : context.params) : null,
    generation: member.roster || !Number.isInteger(context.generation) ? 1 : context.generation,
    bondHbar: member.bondHbar ?? context.bondHbar,
    text: member.text ?? context.description,
    replaces: context.replaces || null,
    reputation: Number(seat.reputation),
    pruned,
    active: !pruned && context.status === "active",
  };
}

async function fleetFacts({ names, parent, rounds, pruneBelow, roster, labels = [] }) {
  const listed = new Set(roster.map((r) => r.name));
  const members = [
    ...roster.map((r) => ({ label: r.name, bondHbar: r.bondHbar, text: r.text, roster: true })),
    ...[...new Set(labels)].filter((label) => !listed.has(label)).map((label) => ({ label })),
  ];
  const facts = [];
  for (const member of members) {
    const fact = await factOf({ names, parent, rounds, pruneBelow }, member).catch(() => null);
    if (fact) facts.push(fact);
  }
  return facts;
}

function pickParent(fleet, replaced) {
  const able = fleet.filter((a) => a.active && a.label !== replaced && a.strategy);
  return able.sort((a, b) => b.reputation - a.reputation || a.label.localeCompare(b.label))[0] || null;
}

function childLabel(strategy, generation, taken) {
  const base = `${strategy}-g${generation}`;
  if (!taken.has(base)) return base;
  const letter = [...SUFFIXES].find((s) => !taken.has(`${base}${s}`));
  if (!letter) throw new Error(`no free name left for another ${base}`);
  return `${base}${letter}`;
}

const bondsHeld = (bondHbar) => Math.ceil(CLAIM_AT_HBAR / (LOSING_PAYOUT * bondHbar));
const fundingFor = (bondHbar, rounds = ROUNDS_FUNDED) => Math.ceil((FEES_HBAR.register + FEES_HBAR.join + bondsHeld(bondHbar) * bondHbar + rounds * FEES_HBAR.round) * 2) / 2;

function planRegrow({ fleet, replaced, round, taken = new Set(), bondHbar, fundHbar }) {
  if (!fleet.some((a) => a.label === replaced)) throw new Error(`${replaced} is not a named agent`);
  const parent = pickParent(fleet, replaced);
  if (!parent) throw new Error("no active agent with a known strategy to regrow from");
  const generation = parent.generation + 1;
  const child = childLabel(parent.strategy, generation, new Set([...taken, ...fleet.map((a) => a.label)]));
  const { params, mutation } = strategyOf(parent.strategy).mutate(parent.params, `${replaced}:${child}`);
  const bond = bondHbar ?? parent.bondHbar;
  const root = fleet.find((a) => a.label === parent.strategy) || parent;
  return {
    round,
    replaced,
    parent: parent.label,
    child,
    strategy: parent.strategy,
    generation,
    params,
    mutation,
    bondHbar: bond,
    fundHbar: fundHbar ?? fundingFor(bond),
    text: `${root.text} Regrown from ${parent.label} with changed parameters.`,
  };
}

function estimateOf(plan) {
  return {
    operatorHbar: Number((plan.fundHbar + FEES_HBAR.create + FEES_HBAR.record).toFixed(2)),
    lines: [
      `operator pays about ${FEES_HBAR.create} HBAR to create the account, ${plan.fundHbar} HBAR as its first balance and about ${FEES_HBAR.record} HBAR for the HCS record`,
      `from that balance the new agent pays about ${FEES_HBAR.register} HBAR for its ERC-8004 entry, ${FEES_HBAR.join} HBAR to join and ${FEES_HBAR.round} HBAR per round (commit, reveal, claim)`,
      `its bond is ${plan.bondHbar} HBAR per round; the balance counts ${bondsHeld(plan.bondHbar)} bonds, because winnings are only claimed once they reach ${CLAIM_AT_HBAR} HBAR`,
      `join, commit and reveal fees are what the newest agent paid on 5 December 2026 (join 95,465 gas, commit 119,798, reveal 77,870); the ERC-8004 entry is estimated on 6 December (register 935,443 gas, then about 420,000 to write its id into the card)`,
      "on Sepolia the delegate sends two transactions (records, subname); test ETH only",
    ],
  };
}

const STEPS = [
  { key: "account", text: "create and fund its Hedera account, and store its key in the accounts file" },
  { key: "agentId", text: "register its ERC-8004 entry, naming its ENS name" },
  { key: "name", text: "create its ENS name with strategy, parameters, parent and consent" },
  { key: "record", text: "write the evolve record to HCS" },
];

function createRegrow({ log, store, chain, names, parent, contractId, registry7930, cardFor, facts, defaults = {}, endpointFor = () => undefined, newKey = () => ethers.Wallet.createRandom().privateKey, now = () => Math.floor(Date.now() / 1000) }) {
  const nameOf = (label) => `${label}.${parent}`;
  const entries = () => store.journal.read().regrown || {};
  const keyOf = (child) => store.accounts.read()[child].key;

  function note(child, patch) {
    const journal = store.journal.read();
    const entry = { ...(journal.regrown?.[child] || {}), ...patch };
    store.journal.write({ ...journal, regrown: { ...(journal.regrown || {}), [child]: entry } });
    return entry;
  }

  async function choose(replaced) {
    const open = Object.values(entries()).find((e) => !e.done && (!replaced || e.replaced === replaced));
    const fleet = await facts([...Object.keys(entries()), ...Object.keys(store.accounts.read())]);
    if (open) return { plan: open, resumed: true, fleet, gone: fleet.find((a) => a.label === open.replaced) || null };
    const replacedBy = (agent) => Object.values(entries()).find((e) => e.done && e.replaced === agent.label)?.child || fleet.find((b) => b.replaces === agent.name)?.label;
    const gone = replaced ? fleet.find((a) => a.label === replaced) : fleet.find((a) => a.pruned && !replacedBy(a));
    if (!gone && replaced) throw new Error(`${replaced} has no name under ${parent}`);
    if (!gone) return { plan: null };
    if (replacedBy(gone)) throw new Error(`${gone.label} was already replaced by ${replacedBy(gone)}`);
    const taken = new Set([...Object.keys(entries()), ...Object.keys(store.accounts.read())]);
    return { plan: planRegrow({ fleet, replaced: gone.label, round: await chain.round(), taken, ...defaults }), resumed: false, gone, fleet };
  }

  async function account(entry) {
    if (entry.account) return entry;
    const held = store.accounts.read()[entry.child] || {};
    const key = held.key || newKey();
    const address = new ethers.Wallet(key).address;
    const saved = { key, evmAddress: address.toLowerCase() };
    if (!held.key) store.accounts.write({ ...store.accounts.read(), [entry.child]: saved });
    const found = held.id || (await chain.findAccount(address));
    const id = found || (await chain.createAccount({ key, fundHbar: entry.fundHbar }));
    store.accounts.write({ ...store.accounts.read(), [entry.child]: { id, ...saved } });
    log(entry.child, found ? `account ${id} was already there` : `account ${id} created with ${entry.fundHbar} HBAR`);
    return note(entry.child, { account: id, address });
  }

  async function identity(entry) {
    if (entry.agentId !== undefined) return entry;
    const found = store.identity.read().agents?.[entry.child] ?? (await chain.findIdentity(entry.address)) ?? undefined;
    const card = () => cardFor({ label: entry.child, text: entry.text, address: entry.address, ensName: nameOf(entry.child) });
    const agentId = found ?? (await chain.register({ key: keyOf(entry.child), card: card() }));
    const saved = store.identity.read();
    store.identity.write({ ...saved, agents: { ...(saved.agents || {}), [entry.child]: agentId } });
    log(entry.child, `ERC-8004 entry #${agentId}${found === undefined ? "" : " was already there"}`);
    return note(entry.child, { agentId });
  }

  async function consentFor(entry, ensName) {
    const consents = store.consents.read();
    const held = consents[entry.child];
    if (held && held.name === ensName && held.account === entry.address && held.expiresAt > now() + CONSENT_RENEW_SEC) return held;
    const consent = await signConsent(new ethers.Wallet(keyOf(entry.child)), ensName, now() + CONSENT_VALID_SEC);
    store.consents.write({ ...consents, [entry.child]: consent });
    return consent;
  }

  async function name(entry) {
    if (entry.name) return entry;
    const ensName = nameOf(entry.child);
    const context = agentContext({
      label: entry.child,
      text: entry.text,
      contractId,
      bondHbar: entry.bondHbar,
      registry7930,
      agentId: entry.agentId,
      strategy: entry.strategy,
      params: entry.params,
      parent: nameOf(entry.parent),
      generation: entry.generation,
      replaces: nameOf(entry.replaced),
    });
    const result = await names.ensureAgent({ label: entry.child, address: entry.address, agentId: entry.agentId, context, consent: await consentFor(entry, ensName), endpoint: endpointFor(entry.child) });
    const ens = store.ens.read();
    store.ens.write({ ...ens, agents: { ...(ens.agents || {}), [entry.child]: { name: result.name, agentId: entry.agentId, address: entry.address } } });
    log(entry.child, `${result.name} is live, regrown from ${nameOf(entry.parent)}`);
    return note(entry.child, { name: result.name });
  }

  async function record(entry) {
    if (entry.record) return entry;
    const receipt = await chain.publish({
      kind: "evolve",
      contract: contractId,
      round: entry.round,
      replaced: entry.replaced,
      parent: entry.parent,
      child: entry.child,
      generation: entry.generation,
      strategy: entry.strategy,
      params: entry.params,
      mutation: entry.mutation,
    });
    log(entry.child, `hcs evolve record #${receipt.sequence}`);
    return note(entry.child, { record: receipt.sequence, done: true });
  }

  async function run({ replaced, dryRun = false, force = false } = {}) {
    const { plan, resumed, gone, fleet } = await choose(replaced);
    if (!plan) return { nothing: true };
    const allowed = resumed || Boolean(gone?.pruned) || force;
    const steps = STEPS.filter((step) => plan[step.key] === undefined).map((step) => step.text);
    if (dryRun) return { plan, resumed, allowed, steps, estimate: estimateOf(plan), fleet };
    if (!allowed) throw new Error(`${plan.replaced} is not pruned on the contract, so nothing was sent; pass --force to regrow anyway`);
    let entry = note(plan.child, plan);
    for (const step of [account, identity, name, record]) entry = await step(entry);
    return { plan: entry, resumed, done: true };
  }

  return { run };
}

const jsonFile = (file, fallback) => ({
  read: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback),
  write: (value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`),
});

function storesIn(root, accountsFile = path.join(root, ".accounts.testnet.json")) {
  const deployments = (name) => path.join(root, "deployments", name);
  return {
    accounts: jsonFile(accountsFile, {}),
    journal: jsonFile(deployments("testnet-regrow.json"), {}),
    identity: jsonFile(deployments("testnet-identity.json"), { agents: {} }),
    ens: jsonFile(deployments("sepolia-ens.json"), {}),
    consents: jsonFile(deployments("sepolia-ens-consents.json"), {}),
  };
}

function hederaChain({ net, rounds, provider, registryAddress, createAccount, register, publish, fetchImpl = fetch, nowSec = () => Math.floor(Date.now() / 1000), wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  async function findAccount(address) {
    const res = await fetchImpl(`${net.mirrorUrl}/accounts/${address}`);
    if (!res.ok) return null;
    return (await res.json()).account || null;
  }

  async function findIdentity(address) {
    const owner = ethers.zeroPadValue(address, 32);
    const range = `timestamp=gte:${nowSec() - LOOKBACK_SEC}&timestamp=lte:${nowSec() + 3_600}`;
    const res = await fetchImpl(`${net.mirrorUrl}/contracts/${registryAddress}/results/logs?topic0=${REGISTERED_TOPIC}&topic2=${owner}&${range}&limit=1&order=desc`);
    if (!res.ok) return null;
    const [log] = (await res.json()).logs || [];
    return log ? Number(BigInt(log.topics[1])) : null;
  }

  async function funded(address) {
    for (let tries = 0; tries < FUNDED_TRIES; tries += 1) {
      if ((await provider.getBalance(address).catch(() => 0n)) > 0n) return;
      await wait(FUNDED_WAIT_MS);
    }
    throw new Error(`${address} shows no balance on the JSON-RPC relay yet; run again in a minute`);
  }

  return {
    round: async () => Number((await rounds.status()).roundId),
    findAccount,
    findIdentity,
    createAccount,
    register: async ({ key, card }) => {
      const wallet = new ethers.Wallet(key, provider);
      await funded(wallet.address);
      return register(wallet, card);
    },
    publish,
  };
}

async function createHederaAccount({ net, operator, key, fundHbar }) {
  const { sdk } = buildHederaSdkClient(net, operator);
  try {
    const publicKey = PrivateKey.fromStringECDSA(key.replace(/^0x/, "")).publicKey;
    const tx = await new AccountCreateTransaction()
      .setECDSAKeyWithAlias(publicKey)
      .setInitialBalance(Hbar.fromTinybars(Math.round(fundHbar * 1e8)))
      .execute(sdk);
    return (await tx.getReceipt(sdk)).accountId.toString();
  } finally {
    sdk.close();
  }
}

function linksOf(net, deployment) {
  return [
    { name: "rounds-contract", endpoint: `${net.explorerUrl}/contract/${deployment.roundsContractId}` },
    { name: "decision-log", endpoint: `${net.explorerUrl}/topic/${deployment.topicId}` },
  ];
}

function amountFrom(text) {
  const value = Number(text);
  return text !== undefined && text !== "" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function regrowFor({ root, net, operator, provider, rounds, deployment, roster, log, accountsFile, readOnly = false, env = process.env }) {
  const store = storesIn(root, accountsFile);
  const ens = store.ens.read();
  if (!ens.parent) throw new Error("no ENS deployment in deployments/sepolia-ens.json");
  if (!readOnly && !operator) throw new Error("set HEDERA_TESTNET_ID and HEDERA_TESTNET_KEY in .env");
  const names = createNames({ deployment: ens, wallet: readOnly ? sepoliaProvider(env) : sepoliaWallet(env) });
  const bus = operator ? createHederaAuditBus({ networkConfig: net, operator, topicId: deployment.topicId }) : null;
  const chain = hederaChain({
    net,
    rounds,
    provider,
    registryAddress: IDENTITY_REGISTRY,
    createAccount: ({ key, fundHbar }) => createHederaAccount({ net, operator, key, fundHbar }),
    register: registerAgent,
    publish: (entry) => bus.publish(entry),
  });
  return createRegrow({
    log,
    store,
    chain,
    names,
    parent: ens.parent,
    contractId: deployment.roundsContractId,
    registry7930: ens.agentRegistry7930,
    cardFor: ({ label, text, address, ensName }) => cardOf({ name: label, text, address, links: linksOf(net, deployment), ensName }),
    facts: (labels) => fleetFacts({ names, parent: ens.parent, rounds, pruneBelow: BigInt(deployment.config.pruneBelow), roster, labels }),
    defaults: { bondHbar: amountFrom(env.REGROW_BOND_HBAR) ?? Number(deployment.config.minBond) / 1e8, fundHbar: amountFrom(env.REGROW_FUND_HBAR) },
    endpointFor: (label) => agentPage(env.SITE_URL, label),
  });
}

function capFrom(text) {
  const value = Number(text);
  return text !== undefined && text !== "" && Number.isInteger(value) && value >= 0 ? value : 1;
}

function autoRegrow({ build, log, env = process.env }) {
  const limit = env.REGROW === "auto" ? capFrom(env.REGROW_MAX) : 0;
  let made = 0;
  let busy = false;

  async function afterOutcome() {
    if (busy || made >= limit) return null;
    busy = true;
    try {
      const result = await build().run();
      if (!result.done) return null;
      made += 1;
      log("regrow", `${result.plan.child} replaces ${result.plan.replaced}; restart the runner to seat it`);
      return result.plan;
    } catch (err) {
      log("regrow", `nothing regrown: ${err.shortMessage || err.message}`);
      return null;
    } finally {
      busy = false;
    }
  }

  return { afterOutcome };
}

module.exports = { createRegrow, regrowFor, autoRegrow, fleetFacts, planRegrow, pickParent, childLabel, fundingFor, estimateOf, storesIn, hederaChain, FEES_HBAR };
