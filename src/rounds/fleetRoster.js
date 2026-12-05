const fs = require("node:fs");
const { createNames, sepoliaProvider, CONTEXT_KEY, HEDERA_TESTNET_COIN_TYPE } = require("./names");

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

module.exports = { fleetNames, activeNames, reasonToSkip };
