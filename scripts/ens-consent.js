const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { normalizeEcdsaKey } = require("../src/config/env");
const { ROSTER, JUDGE } = require("../src/rounds/roster");
const { signConsent } = require("../src/rounds/names");

const ROOT = path.join(__dirname, "..");
const ENS_FILE = path.join(ROOT, "deployments", "sepolia-ens.json");
const CONSENTS_FILE = path.join(ROOT, "deployments", "sepolia-ens-consents.json");
const VALID_DAYS = 365;
const RENEW_DAYS = 30;

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const log = (who, msg) => console.log(`${who.padEnd(8)} ${msg}`);

async function main() {
  const accounts = readJson(process.argv[2] || path.join(ROOT, ".accounts.testnet.json"));
  const ens = readJson(ENS_FILE);
  const consents = fs.existsSync(CONSENTS_FILE) ? readJson(CONSENTS_FILE) : {};
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + VALID_DAYS * 86_400;

  for (const agent of [...ROSTER, JUDGE]) {
    const named = ens.agents[agent.name];
    const account = accounts[agent.account];
    if (!named || !account) {
      log(agent.name, `skipped: no ${named ? "account key" : "ENS name"} for it yet`);
      continue;
    }
    const wallet = new ethers.Wallet(normalizeEcdsaKey(account.key));
    if (wallet.address !== named.address) {
      log(agent.name, `skipped: this key is ${wallet.address}, but ${named.name} points to ${named.address}`);
      continue;
    }
    const held = consents[agent.name];
    if (held && held.name === named.name && held.account === wallet.address && held.expiresAt > now + RENEW_DAYS * 86_400) {
      log(agent.name, `kept: the consent for ${named.name} is still valid`);
      continue;
    }
    consents[agent.name] = await signConsent(wallet, named.name, expiresAt);
    log(agent.name, `signed: ${named.name} may list ${wallet.address} until ${new Date(expiresAt * 1000).toISOString().slice(0, 10)}`);
  }
  fs.writeFileSync(CONSENTS_FILE, `${JSON.stringify(consents, null, 2)}\n`);
  console.log(`wrote ${path.relative(ROOT, CONSENTS_FILE)}; it holds signatures only, no keys. Commit it, then run scripts/ens-fleet.js where SEPOLIA_OPERATOR_KEY is set.`);
}

main().catch((err) => {
  console.error(`ens-consent failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
