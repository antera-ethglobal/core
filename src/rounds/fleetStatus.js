const fs = require("node:fs");
const { createNames, sepoliaWallet, statusOf, HEDERA_TESTNET_COIN_TYPE } = require("./names");

const IDLE = { sync: async () => [] };

function createStatusSync({ names, parent, rounds, pruneBelow, roster, log }) {
  let busy = false;

  async function run() {
    const changed = [];
    for (const member of roster) {
      const address = await names.readAddress(`${member.name}.${parent}`, HEDERA_TESTNET_COIN_TYPE).catch(() => null);
      if (!address) continue;
      const status = statusOf(await rounds.agents(address), pruneBelow);
      const result = await names.setStatus(member.name, status);
      if (!result.changed) continue;
      log("ens", `${result.name} is now ${status} ${result.hash}`);
      changed.push(member.name);
    }
    return changed;
  }

  async function sync() {
    if (busy) return [];
    busy = true;
    try {
      return await run();
    } catch (err) {
      log("ens", `status not synced: ${err.shortMessage || err.message}`);
      return [];
    } finally {
      busy = false;
    }
  }

  return { sync };
}

function fleetStatus({ file, rounds, pruneBelow, roster, log, env = process.env }) {
  if (env.ROSTER_SOURCE === "code" || !env.SEPOLIA_OPERATOR_KEY || !fs.existsSync(file)) return IDLE;
  try {
    const deployment = JSON.parse(fs.readFileSync(file, "utf8"));
    const names = createNames({ deployment, wallet: sepoliaWallet(env) });
    return createStatusSync({ names, parent: deployment.parent, rounds, pruneBelow, roster, log });
  } catch (err) {
    log("ens", `status sync is off: ${err.shortMessage || err.message}`);
    return IDLE;
  }
}

module.exports = { fleetStatus, createStatusSync };
