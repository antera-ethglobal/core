const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
const { loadEnv } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");

loadEnv();

const HBAR = 100_000_000n;
const OUT = path.join(__dirname, "..", "deployments", "testnet-rounds.json");
const PRINCIPAL_HBAR = BigInt(process.env.ROUNDS_PRINCIPAL_HBAR || 50);
const GAS_FUND_HBAR = BigInt(process.env.ROUNDS_GAS_HBAR || 80);
const BLEND_SEC = 120;
const MAX_SHIFT_BPS = 1_500;
const ACCOUNTS = path.join(__dirname, "..", ".accounts.testnet.json");

const CONFIG = {
  commitSec: 240,
  revealSec: 180,
  horizonSec: 900,
  retrySec: 600,
  maxWaitSec: 3600,
  minBond: HBAR,
  thresholdBps: 5_500,
  sizeCapBps: 5_000,
  maxPosition: 20n * HBAR,
  firstLossBps: 2_000,
  carryBps: 2_000,
  maxSlippageBps: 300,
  learningBps: 5_000,
  pruneBelow: 2_000,
  gasFloor: 10n * HBAR,
  decideGas: 3_500_000,
  settleGas: 3_500_000,
  minTrade: HBAR,
};

async function contractIdOf(net, address) {
  const res = await fetch(`${net.mirrorUrl}/contracts/${address}`);
  return res.ok ? (await res.json()).contract_id : null;
}

async function main() {
  const net = getNetworkConfig("testnet");
  const [owner] = await ethers.getSigners();
  const weibar = (hbar) => hbar * HBAR * net.weibarsPerUnit;

  const Factory = await ethers.getContractFactory("ZoebiusRounds");
  const rounds = await Factory.deploy(
    net.scheduleEngine,
    net.dexRouter,
    net.priceOracle,
    net.hedgeToken,
    net.wrappedNative,
    CONFIG,
    BLEND_SEC,
    MAX_SHIFT_BPS,
    { gasLimit: 6_000_000 },
  );
  await rounds.waitForDeployment();
  const address = await rounds.getAddress();
  console.log(`ZoebiusRounds: ${net.explorerUrl}/contract/${address}`);

  await (await rounds.associate({ gasLimit: 1_000_000 })).wait();
  console.log(`Associated ${net.hedgeTokenId}`);

  const deposit = await (await rounds.deposit({ value: weibar(PRINCIPAL_HBAR), gasLimit: 300_000 })).wait();
  console.log(`Deposited ${PRINCIPAL_HBAR} HBAR: ${net.explorerUrl}/transaction/${deposit.hash}`);

  await (await owner.sendTransaction({ to: address, value: weibar(GAS_FUND_HBAR), gasLimit: 150_000 })).wait();
  console.log(`Funded ${GAS_FUND_HBAR} HBAR for scheduled calls`);

  const judge = fs.existsSync(ACCOUNTS) ? JSON.parse(fs.readFileSync(ACCOUNTS, "utf8")).judge : null;
  const aggregator = judge ? new ethers.Wallet(judge.key).address : ethers.ZeroAddress;
  if (judge) {
    await (await rounds.setAggregator(aggregator, { gasLimit: 150_000 })).wait();
    console.log(`Aggregator seat: ${judge.id}`);
  }

  const contractId = await contractIdOf(net, address);
  const record = {
    network: "testnet",
    deployedAt: new Date().toISOString(),
    roundsAddress: address,
    roundsContractId: contractId,
    hedgeToken: net.hedgeTokenId,
    priceOracle: net.priceOracle,
    dexRouter: net.dexRouterId,
    topicId: fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")).topicId || null : null,
    blendSec: BLEND_SEC,
    maxShiftBps: MAX_SHIFT_BPS,
    aggregator,
    config: Object.fromEntries(Object.entries(CONFIG).map(([k, v]) => [k, v.toString()])),
  };
  fs.writeFileSync(OUT, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Saved ${path.relative(process.cwd(), OUT)} (${contractId})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
