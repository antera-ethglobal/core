const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { loadEnv, resolveOperator } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { ROSTER, JUDGE } = require("../src/rounds/roster");
const { regrowFor } = require("../src/rounds/regrow");

const ROOT = path.join(__dirname, "..");
const BPS = 10_000;

const log = (who, msg) => console.log(`${who.padEnd(10)} ${msg}`);
const has = (flag) => process.argv.includes(flag);
const valueOf = (flag) => (has(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const repText = (agent) => (agent.reputation / BPS).toFixed(4);

function show({ plan, resumed, allowed, steps, estimate, fleet }, parent, pruneBelow) {
  const gone = fleet.find((a) => a.label === plan.replaced);
  const from = fleet.find((a) => a.label === plan.parent);
  const changes = Object.entries(plan.mutation).map(([key, { from: before, to }]) => `${key} ${before} -> ${to}`);
  log("plan", resumed ? "an unfinished run was found; a real run resumes it. Nothing was sent now" : "nothing was sent");
  log("replaces", `${plan.replaced}.${parent}${gone ? `, reputation ${repText(gone)} against the cut-off ${(Number(pruneBelow) / BPS).toFixed(2)}` : ""}`);
  if (!allowed) log("", "it is not pruned yet: a real run refuses unless --force is given");
  log("parent", `${plan.parent}.${parent}${from ? `, reputation ${repText(from)}, the best active agent with parameters` : ""}`);
  log("child", `${plan.child}.${parent}, generation ${plan.generation}, strategy ${plan.strategy}, bond ${plan.bondHbar} HBAR`);
  log("parameters", changes.length ? changes.join(", ") : "unchanged");
  steps.forEach((text, i) => log(`step ${i + 1}`, text));
  log("cost", `about ${estimate.operatorHbar} HBAR from the operator`);
  for (const line of estimate.lines) log("", line);
}

async function main() {
  loadEnv();
  const dryRun = has("--dry-run");
  const net = getNetworkConfig("testnet");
  const deployment = readJson("deployments/testnet-rounds.json");
  const abi = readJson("artifacts/contracts/ZoebiusRounds.sol/ZoebiusRounds.json").abi;
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const rounds = new ethers.Contract(deployment.roundsAddress, abi, provider);
  const regrow = regrowFor({
    root: ROOT,
    net,
    operator: resolveOperator("testnet"),
    provider,
    rounds,
    deployment,
    roster: [...ROSTER, JUDGE],
    log,
    accountsFile: valueOf("--accounts"),
    readOnly: dryRun,
  });
  const result = await regrow.run({ replaced: valueOf("--for"), dryRun, force: has("--force") });
  if (result.nothing) return log("regrow", "no pruned agent is waiting for a replacement");
  if (dryRun) return show(result, readJson("deployments/sepolia-ens.json").parent, deployment.config.pruneBelow);
  log("regrow", `${result.plan.child} replaces ${result.plan.replaced}; restart the runner to seat it`);
}

main().catch((err) => {
  console.error(`regrow failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
