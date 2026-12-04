const fs = require("node:fs");
const path = require("node:path");

const DER_ECDSA_PREFIX = "3030020100300706052b8104000a04220420";

function loadEnv(customPath) {
  const target = customPath || path.join(__dirname, "..", "..", ".env");
  if (fs.existsSync(target)) {
    process.loadEnvFile(target);
  }
}

function normalizeEcdsaKey(raw) {
  let cleaned = (raw || "").trim().replace(/^0x/, "").toLowerCase();
  if (!cleaned) return null;
  if (cleaned.startsWith(DER_ECDSA_PREFIX)) {
    cleaned = cleaned.slice(DER_ECDSA_PREFIX.length);
  }
  if (!/^[0-9a-f]{64}$/.test(cleaned)) {
    throw new Error("Invalid ECDSA private key format");
  }
  return `0x${cleaned}`;
}

function resolveOperator(networkName, env = process.env) {
  if (networkName === "mainnet" && env.ALLOW_MAINNET !== "yes") {
    return null;
  }
  const prefix = `HEDERA_${networkName.toUpperCase()}`;
  const id = (env[`${prefix}_ID`] || "").trim();
  const key = normalizeEcdsaKey(env[`${prefix}_KEY`]);
  if (!id || !key) return null;
  return { id, key };
}

function resolveRoleAccount(roleName, env = process.env) {
  const prefix = `AGENT_${roleName.toUpperCase()}`;
  const id = (env[`${prefix}_ID`] || "").trim();
  const key = normalizeEcdsaKey(env[`${prefix}_KEY`]);
  if (!id || !key) return null;
  return { id, key };
}

module.exports = {
  loadEnv,
  normalizeEcdsaKey,
  resolveOperator,
  resolveRoleAccount,
};
