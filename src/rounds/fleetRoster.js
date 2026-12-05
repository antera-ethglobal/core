const fs = require("node:fs");
const { ethers } = require("ethers");
const { strategyOf } = require("./strategies");
const { createNames, sepoliaProvider, CONTEXT_KEY, HEDERA_TESTNET_COIN_TYPE } = require("./names");

const MAX_REGROWN_BOND_HBAR = 5;
const FORECASTER_SEATS = 7;

function statusIn(context) {
  try {
    return JSON.parse(context).status || null;
  } catch {
    return null;
  }
}

async function factOf(names, name) {
  if (!(await names.exists(name))) return { exists: false };
  const [context, address] = await Promise.all([names.readText(name, CONTEXT_KEY), names.readAddress(name, HEDERA_TESTNET_COIN_TYPE).catch(() => null)]);
  return { exists: true, status: statusIn(context), address };
}

function reasonToSkip(fact, walletAddress) {
  if (!fact.exists) return "has no ENS name";
  if (fact.status !== "active") return `is ${fact.status || "without a status"} on ENS`;
  if (fact.address !== walletAddress) return "has another account on its ENS name";
  return null;
}

async function activeNames({ names, parent, roster, addressOf, log }) {
  const active = new Set();
  for (const member of roster) {
    const walletAddress = addressOf(member);
    if (!walletAddress) continue;
    const reason = reasonToSkip(await factOf(names, `${member.name}.${parent}`), walletAddress);
    if (reason) log("ens", `${member.name} ${reason}, left out`);
    else active.add(member.name);
  }
  log("ens", `roster from ${parent}: ${[...active].join(", ") || "nobody"}`);
  return active;
}

async function fleetNames({ file, roster, addressOf, log, env = process.env }) {
  if (env.ROSTER_SOURCE === "code" || !fs.existsSync(file)) return null;
  const deployment = JSON.parse(fs.readFileSync(file, "utf8"));
  try {
    const names = createNames({ deployment, wallet: sepoliaProvider(env) });
    return await activeNames({ names, parent: deployment.parent, roster, addressOf, log });
  } catch (err) {
    log("ens", `could not read ${deployment.parent} (${err.shortMessage || err.message}); using the built-in roster`);
    return null;
  }
}

function contextIn(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function addressFor(key) {
  try {
    return new ethers.Wallet(key).address;
  } catch {
    return null;
  }
}

async function regrownFrom({ names, parent, candidates, room, log }) {
  const seats = [];
  for (const { role, address } of candidates) {
    const name = `${role}.${parent}`;
    if (!(await names.exists(name))) continue;
    const [text, onName] = await Promise.all([names.readText(name, CONTEXT_KEY), names.readAddress(name, HEDERA_TESTNET_COIN_TYPE).catch(() => null)]);
    const context = contextIn(text);
    const strategy = strategyOf(context.strategy);
    const usableBond = typeof context.bondHbar === "number" && context.bondHbar > 0 && context.bondHbar <= MAX_REGROWN_BOND_HBAR;
    const reason =
      reasonToSkip({ exists: true, status: context.status || null, address: onName }, address) ||
      (!strategy && "names no known strategy on ENS") ||
      (!usableBond && "has no usable bond on ENS") ||
      (seats.length >= room && "finds no free seat");
    if (reason) {
      log("ens", `${role} ${reason}, left out`);
      continue;
    }
    seats.push({ name: role, account: role, bondHbar: context.bondHbar, strategy: context.strategy, params: strategy.params(context.params), forecast: strategy.make(context.params) });
  }
  if (seats.length) log("ens", `regrown agents from ${parent}: ${seats.map((seat) => `${seat.name} (${seat.strategy})`).join(", ")}`);
  return seats;
}

async function regrownSeats({ file, accounts, taken, room, log, env = process.env }) {
  if (env.ROSTER_SOURCE === "code" || !fs.existsSync(file)) return [];
  try {
    const candidates = Object.entries(accounts)
      .filter(([role, account]) => !taken.includes(role) && account?.id && account?.key)
      .map(([role, account]) => ({ role, address: addressFor(account.key) }))
      .filter((candidate) => candidate.address);
    if (candidates.length === 0) return [];
    const deployment = JSON.parse(fs.readFileSync(file, "utf8"));
    const names = createNames({ deployment, wallet: sepoliaProvider(env) });
    return await regrownFrom({ names, parent: deployment.parent, candidates, room, log });
  } catch (err) {
    log("ens", `could not read regrown agents (${err.shortMessage || err.message}); none seated`);
    return [];
  }
}

module.exports = { fleetNames, activeNames, reasonToSkip, regrownSeats, regrownFrom, FORECASTER_SEATS };
