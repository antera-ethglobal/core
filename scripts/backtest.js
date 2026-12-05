const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");
const { getNetworkConfig } = require("../src/config/networks");
const forecasters = require("../src/rounds/forecasters");
const { createBasis, PARAMS } = require("../src/rounds/basis");
const { fetchPrints } = require("../src/rounds/feedHistory");
const { fetchCandles } = require("../src/rounds/spot");
const { replay, summarize } = require("../src/rounds/replay");
const { LEAD_SEC } = require("../src/rounds/judgeWindow");
const { ROSTER, JUDGE } = require("../src/rounds/roster");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "cache", "backtest.json");
const OUT = path.join(ROOT, "web", "public", "backtest.json");
const PRINTS = 1500;
const K_GRID = [10, 25, 50, 75, 100, 150, 200];
const DEADBAND_GRID = [0, 0.0005, 0.001, 0.0015, 0.002, 0.003];
const PATH_POINTS = 100;
const STAND_IN = "judgeStandIn";

async function loadData(fresh) {
  if (!fresh && fs.existsSync(DATA)) return JSON.parse(fs.readFileSync(DATA, "utf8"));
  const net = getNetworkConfig("testnet");
  const provider = new ethers.JsonRpcProvider(net.rpcUrl, net.chainId, { staticNetwork: true });
  const prints = await fetchPrints(provider, net.priceOracle, PRINTS);
  const spot = await fetchCandles(prints[0].t - 300, prints[prints.length - 1].t);
  const data = { prints, ...spot };
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, JSON.stringify(data));
  return data;
}

function agentsFor(basis) {
  const registry = { ...forecasters, basis };
  return ROSTER.filter((r) => registry[r.name]).map((r) => ({ name: r.name, bondHbar: r.bondHbar, forecast: registry[r.name] }));
}

function run(data, rules, params, judgeParams) {
  const judge = judgeParams && { name: STAND_IN, bondHbar: JUDGE.bondHbar, forecast: createBasis(judgeParams) };
  return replay({ prints: data.prints, candles: data.candles, agents: agentsFor(createBasis(params)), judge, rules });
}

function bestOnFirstHalf(key, rowsFor) {
  const tried = K_GRID.flatMap((k) => DEADBAND_GRID.map((deadband) => ({ k, deadband })));
  const scored = tried.map((params) => ({ params, score: summarize(rowsFor(params))[key].first }));
  return scored.sort((a, b) => b.score - a.score)[0].params;
}

async function main() {
  const web = await import("../web/lib/rules.js");
  const rules = { ...web, ...web.RULES };
  const data = await loadData(process.argv.includes("--fresh"));
  const picked = bestOnFirstHalf("basis", (params) => run(data, rules, params));
  const judgePicked = bestOnFirstHalf("final", (params) => run(data, rules, picked, params));
  const rows = run(data, rules, picked, judgePicked);
  const table = summarize(rows);
  const step = Math.max(1, Math.floor(rows.length / PATH_POINTS));
  const report = {
    source: data.source,
    from: rows[0].t,
    to: rows[rows.length - 1].t,
    rounds: rows.length,
    coinFlip: 0.75,
    judge: "stand-in: the language model is not replayed; the basis rule takes the judge's seat, " + LEAD_SEC + " s before decide, capped at " + Math.round(rules.maxShift * 100) + " points",
    params: picked,
    judgeParams: judgePicked,
    scores: table,
    reputation: rows.filter((_, i) => i % step === 0 || i === rows.length - 1).map((r) => ({ t: r.t, ...r.reputation })),
  };
  fs.writeFileSync(OUT, `${JSON.stringify(report, null, 1)}\n`);
  const show = (v) => (v === null ? "-" : v.toFixed(4));
  console.log(`${rows.length} rounds, spot from ${data.source}; 0.7500 = always 50%`);
  console.log("name           all     first   second");
  for (const [name, s] of Object.entries(table)) console.log(`${name.padEnd(14)} ${show(s.all)}  ${show(s.first)}  ${show(s.second)}`);
  console.log(`judge stand-in picked on first half: k=${judgePicked.k} deadband=${judgePicked.deadband}`);
  console.log(`picked on first half: k=${picked.k} deadband=${picked.deadband}; in src/rounds/basis.js: k=${PARAMS.k} deadband=${PARAMS.deadband}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
