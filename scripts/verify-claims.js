const fs = require("node:fs");
const path = require("node:path");

const DEPLOYMENT_FILE = path.join(__dirname, "..", "deployments", "testnet.json");
const RPC_URL = "https://testnet.hashio.io/api";
const MIRROR_URL = "https://testnet.mirrornode.hedera.com/api/v1";
const TINYBARS_PER_HBAR = 100_000_000;

const SELECTORS = {
  vaultPrincipal: "0x428bae13",
  totalProtectedLosses: "0x1397b283",
  roundCount: "0x127f0b3f",
  getRound: "0x8f1327c0",
  getAllAgents: "0x860e4ac6",
  getAgent: "0xfb3551ff",
  maxCapitalFor: "0xb024c7aa",
  pruneThreshold: "0x3fe748f4",
};

function strip0x(hex) {
  return (hex || "").startsWith("0x") ? hex.slice(2) : hex || "";
}

function word(hex, index) {
  return strip0x(hex).slice(index * 64, index * 64 + 64).padStart(64, "0");
}

function toBigInt(w) {
  return BigInt("0x" + (w || "0"));
}

function padAddress(addr) {
  return strip0x(addr).toLowerCase().padStart(64, "0");
}

function padUint256(val) {
  return BigInt(val).toString(16).padStart(64, "0");
}

async function rpcCall(to, data) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to, data }, "latest"],
    }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || "RPC error");
  return body.result;
}

async function mirror(pathname) {
  const res = await fetch(`${MIRROR_URL}${pathname}`);
  if (!res.ok) throw new Error(`Mirror HTTP ${res.status} for ${pathname}`);
  return res.json();
}

async function scheduleExecution(scheduleAddr, vaultAddr) {
  const [schedule, vault] = await Promise.all([
    mirror(`/schedules/0.0.${BigInt(scheduleAddr).toString()}`),
    mirror(`/contracts/${vaultAddr}`),
  ]);
  return {
    executed: Boolean(schedule.executed_timestamp),
    paidByVault: schedule.payer_account_id === vault.contract_id,
    detail: `schedule=${schedule.schedule_id} executed=${schedule.executed_timestamp || "no"} payer=${schedule.payer_account_id} vault=${vault.contract_id}`,
  };
}

async function main() {
  const deployment = JSON.parse(fs.readFileSync(DEPLOYMENT_FILE, "utf8"));
  const vault = deployment.vaultAddress;
  const registry = deployment.registryAddress;
  const topicId = deployment.topicId;

  const checks = [];
  const record = (name, ok, detail) => {
    checks.push({ name, ok, detail });
    const mark = ok ? "PASS" : "FAIL";
    console.log(`[${mark}] ${name} — ${detail}`);
  };

  const [principalHex, protectedHex, roundCountHex, roundOneHex, agentsHex, thresholdHex] = await Promise.all([
    rpcCall(vault, SELECTORS.vaultPrincipal),
    rpcCall(vault, SELECTORS.totalProtectedLosses),
    rpcCall(vault, SELECTORS.roundCount),
    rpcCall(vault, SELECTORS.getRound + padUint256(1)),
    rpcCall(registry, SELECTORS.getAllAgents),
    rpcCall(registry, SELECTORS.pruneThreshold),
  ]);
  const pruneThreshold = Number(toBigInt(word(thresholdHex, 0)));

  const principalHbar = Number(toBigInt(word(principalHex, 0))) / TINYBARS_PER_HBAR;
  const protectedHbar = Number(toBigInt(word(protectedHex, 0))) / TINYBARS_PER_HBAR;
  const roundCount = Number(toBigInt(word(roundCountHex, 0)));

  record("Vault principal active", principalHbar > 0, `${principalHbar} HBAR on Hedera Testnet (${vault})`);

  const scheduleAddr = "0x" + word(roundOneHex, 8).slice(24).toLowerCase();
  const openFlag = toBigInt(word(roundOneHex, 11)) !== 0n;
  const settledFlag = toBigInt(word(roundOneHex, 12)) !== 0n;
  const capitalAlloc = Number(toBigInt(word(roundOneHex, 2))) / TINYBARS_PER_HBAR;
  const capitalRet = Number(toBigInt(word(roundOneHex, 13))) / TINYBARS_PER_HBAR;
  const bondSlashed = Number(toBigInt(word(roundOneHex, 14))) / TINYBARS_PER_HBAR;
  const hasSchedule = !/^0x0+$/.test(scheduleAddr);

  const proof = hasSchedule ? await scheduleExecution(scheduleAddr, vault) : null;
  record(
    "Round #1 closed by Hedera's scheduler (0x16b), paid by the vault",
    roundCount >= 1 && settledFlag && !openFlag && Boolean(proof?.executed && proof?.paidByVault),
    proof ? proof.detail : "no schedule address on round #1",
  );

  const vaultShortfall = Math.max(0, capitalAlloc - capitalRet - bondSlashed);
  record(
    "First-loss bond absorbed drawdown without hurting vault",
    bondSlashed > 0 && protectedHbar >= bondSlashed && vaultShortfall < 1e-8,
    `bondSlashed=${bondSlashed.toFixed(6)} HBAR, vaultLoss=${vaultShortfall.toFixed(6)} HBAR`,
  );

  const agentCount = Number(toBigInt(word(agentsHex, 1)));
  let prunedFound = false;
  let prunedDetail = "none";
  for (let i = 0; i < agentCount; i += 1) {
    const addr = "0x" + word(agentsHex, 2 + i).slice(24).toLowerCase();
    const [profileHex, capHex] = await Promise.all([
      rpcCall(registry, SELECTORS.getAgent + padAddress(addr)),
      rpcCall(registry, SELECTORS.maxCapitalFor + padAddress(addr) + padUint256(TINYBARS_PER_HBAR)),
    ]);
    const tupleBaseWord = Number(toBigInt(word(profileHex, 0))) / 32;
    const score = Number(toBigInt(word(profileHex, tupleBaseWord + 2)));
    const pruned = toBigInt(word(profileHex, tupleBaseWord + 6)) !== 0n;
    const capHbar = Number(toBigInt(word(capHex, 0))) / TINYBARS_PER_HBAR;
    if (pruned && score < pruneThreshold && capHbar === 0) {
      prunedFound = true;
      prunedDetail = `${addr} score=${score} pruned=${pruned} cap=${capHbar}`;
    }
  }
  record(`Agent below score ${pruneThreshold} pruned on-chain`, prunedFound, prunedDetail);

  const [topicRes, rateRes] = await Promise.all([
    fetch(`${MIRROR_URL}/topics/${topicId}/messages?order=desc&limit=25`),
    fetch(`${MIRROR_URL}/network/exchangerate`),
  ]);
  const topicJson = await topicRes.json();
  const rateJson = await rateRes.json();
  const msgCount = (topicJson.messages || []).length;
  const rateUsd =
    rateJson?.current_rate?.cent_equivalent && rateJson?.current_rate?.hbar_equivalent
      ? Number(rateJson.current_rate.cent_equivalent) / Number(rateJson.current_rate.hbar_equivalent) / 100
      : 0;

  record("HCS public audit trail readable on Mirror Node", msgCount >= 10, `topic=${topicId}, recentMessages=${msgCount}`);
  record("Hedera network exchange rate readable (hourly, display only)", rateUsd > 0, `HBAR=$${rateUsd.toFixed(4)}`);

  const passed = checks.filter((c) => c.ok).length;
  console.log(`\nVerified ${passed}/${checks.length} claims directly against Hedera Testnet.`);
  if (passed !== checks.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
