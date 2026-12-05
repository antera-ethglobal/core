const assert = require("node:assert/strict");
const { ethers, network } = require("hardhat");

const ONE = 100_000_000n;
const RATE = 100_000n;
const START_PRICE = 5_000_000n;
const BLEND_SEC = 120;
const MAX_SHIFT_BPS = 1_500;
const PHASE = { Open: 1n, Decided: 2n, Settled: 3n, Voided: 4n };
const CONFIG = {
  commitSec: 240,
  revealSec: 180,
  horizonSec: 900,
  retrySec: 600,
  maxWaitSec: 3_600,
  minBond: ONE,
  thresholdBps: 5_500,
  sizeCapBps: 5_000,
  maxPosition: 20n * ONE,
  firstLossBps: 2_000,
  carryBps: 2_000,
  maxSlippageBps: 300,
  learningBps: 5_000,
  pruneBelow: 2_000,
  gasFloor: 10n * ONE,
  decideGas: 3_500_000,
  settleGas: 3_500_000,
  minTrade: ONE,
};

describe("ZoebiusRounds", () => {
  let owner, saver, a, b, c, judge, others;
  let scheduler, token, router, oracle, rounds;

  const saltOf = (agent) => ethers.id(`salt:${agent.address}`);
  const reveal = (agent, probBps) => rounds.connect(agent).reveal(probBps, saltOf(agent));
  const repOf = async (agent) => (await rounds.agents(agent.address)).reputation;
  const unauthorized = () => new RegExp(`Unauthorized|${rounds.interface.getError("Unauthorized").selector}`);

  async function moveTo(time) {
    await network.provider.send("evm_setNextBlockTimestamp", [Number(time)]);
    await network.provider.send("evm_mine");
  }

  async function seal(agent, probBps, bond = ONE) {
    const id = await rounds.roundCount();
    const hash = await rounds.commitmentOf(id, agent.address, probBps, saltOf(agent));
    return rounds.connect(agent).commit(hash, { value: bond });
  }

  async function eventsIn(pending, name) {
    const receipt = await (await pending).wait();
    return receipt.logs.map((log) => rounds.interface.parseLog(log)).filter((e) => e && e.name === name);
  }

  async function decideRound(forecasts, blend) {
    const id = await rounds.roundCount();
    for (const [agent, probBps, bond] of forecasts) await seal(agent, probBps, bond);
    const round = await rounds.getRound(id);
    await moveTo(round.commitEnd);
    for (const [agent, probBps] of forecasts) await reveal(agent, probBps);
    await moveTo(round.revealEnd);
    if (blend) await rounds.connect(judge).blend(blend, { value: ONE });
    await moveTo(await rounds.decideAt(id));
    return rounds.decide();
  }

  async function settleRound(exitPrice, { keepRunning = false } = {}) {
    const round = await rounds.getRound(await rounds.roundCount());
    await moveTo(round.settleAfter);
    await oracle.update(exitPrice, round.settleAfter);
    if (!keepRunning) await rounds.halt();
    return rounds.settle();
  }

  async function deploy(fuel = 30n * ONE) {
    await network.provider.send("hardhat_reset");
    [owner, saver, a, b, c, judge, ...others] = await ethers.getSigners();
    scheduler = await (await ethers.getContractFactory("MockScheduleEngine")).deploy();
    token = await (await ethers.getContractFactory("MockToken")).deploy();
    router = await (await ethers.getContractFactory("MockDexRouter")).deploy(await token.getAddress(), others[0].address, RATE);
    await owner.sendTransaction({ to: await router.getAddress(), value: 500n * ONE });
    oracle = await (await ethers.getContractFactory("MockPriceOracle")).deploy(START_PRICE);
    rounds = await (await ethers.getContractFactory("ZoebiusRounds")).deploy(
      await scheduler.getAddress(),
      await router.getAddress(),
      await oracle.getAddress(),
      await token.getAddress(),
      others[0].address,
      CONFIG,
      BLEND_SEC,
      MAX_SHIFT_BPS,
    );
    await rounds.associate();
    await rounds.connect(saver).deposit({ value: 40n * ONE });
    await owner.sendTransaction({ to: await rounds.getAddress(), value: fuel });
    for (const agent of [a, b, c, judge]) await rounds.connect(agent).join();
    await rounds.setAggregator(judge.address);
  }

  beforeEach(async () => {
    await deploy();
    await rounds.start();
  });

  it("takes a sealed forecast and only the matching reveal, inside each window", async () => {
    await seal(a, 7_000);
    await assert.rejects(seal(a, 7_000), /AlreadyCommitted/);
    await assert.rejects(seal(others[1], 7_000), /NotJoined/);
    await assert.rejects(seal(b, 4_000, ONE - 1n), /InvalidAmount/);
    await assert.rejects(reveal(a, 7_000), /WrongPhase/);
    await moveTo((await rounds.getRound(1)).commitEnd);
    await assert.rejects(seal(b, 4_000), /WrongPhase/);
    await assert.rejects(reveal(a, 6_000), /BadReveal/);
    await reveal(a, 7_000);
    await assert.rejects(reveal(a, 7_000), /BadReveal/);
    const entry = await rounds.entryOf(1, a.address);
    assert.equal(entry.revealed, true);
    assert.equal(entry.probBps, 7_000n);
  });

  it("keeps the bond of a forecast that was never revealed", async () => {
    await seal(a, 7_000, 2n * ONE);
    await seal(b, 4_000);
    const round = await rounds.getRound(1);
    await moveTo(round.commitEnd);
    await reveal(a, 7_000);
    await moveTo(await rounds.decideAt(1));
    const forfeits = await eventsIn(rounds.decide(), "Forfeited");
    assert.equal(forfeits.length, 1);
    assert.equal(forfeits[0].args.agent, b.address);
    assert.equal(await rounds.principal(), 41n * ONE);
    assert.equal(await rounds.heldBonds(), 2n * ONE);
    assert.equal((await rounds.getRound(1)).revealedBond, 2n * ONE);
  });

  it("weighs forecasts by bond times track record", async () => {
    await decideRound([[a, 7_000, 2n * ONE], [b, 4_000, ONE]]);
    assert.equal((await rounds.blendOf(1)).crowdBps, 6_000n);
    assert.equal((await rounds.getRound(1)).consensusBps, 6_000n);
  });

  it("lets only the judge blend, after reveals and before decide, with its own bond", async () => {
    await seal(a, 5_000);
    const round = await rounds.getRound(1);
    await moveTo(round.commitEnd);
    await reveal(a, 5_000);
    await assert.rejects(rounds.connect(judge).blend(9_000, { value: ONE }), /WrongPhase/);
    await moveTo(round.revealEnd);
    await assert.rejects(rounds.connect(b).blend(9_000, { value: ONE }), unauthorized());
    await assert.rejects(rounds.connect(judge).blend(9_000, { value: ONE - 1n }), /InvalidAmount/);
    await rounds.connect(judge).blend(9_000, { value: ONE });
    await assert.rejects(rounds.connect(judge).blend(9_000, { value: ONE }), /AlreadyCommitted/);
  });

  it("refuses a judge view that arrives at decide time", async () => {
    await seal(a, 5_000);
    const round = await rounds.getRound(1);
    await moveTo(round.commitEnd);
    await reveal(a, 5_000);
    await moveTo(await rounds.decideAt(1));
    await assert.rejects(rounds.connect(judge).blend(9_000, { value: ONE }), /WrongPhase/);
  });

  it("moves the crowd toward the judge by at most the cap, scaled by the judge's record", async () => {
    await decideRound([[a, 5_000, ONE]], 9_000);
    const blend = await rounds.blendOf(1);
    assert.equal(blend.agent, judge.address);
    assert.equal(blend.crowdBps, 5_000n);
    assert.equal(blend.aggregatorBps, 9_000n);
    assert.equal(blend.finalBps, 5_750n);
    assert.equal((await rounds.getRound(1)).revealedBond, 2n * ONE);
  });

  it("holds half in HBAR with no view, and leans only as far as the size and position caps allow", async () => {
    await decideRound([[a, 5_000, ONE]]);
    let round = await rounds.getRound(1);
    assert.equal(round.targetHbarBps, 5_000n);
    assert.equal(round.traded, -20n * ONE);
    assert.equal(await rounds.principal(), 20n * ONE);
    assert.equal(await rounds.tokenBalance(), 200n * ONE);
    await settleRound(5_100_000n, { keepRunning: true });

    await decideRound([[a, 9_000, ONE]]);
    round = await rounds.getRound(2);
    assert.equal(round.targetHbarBps, 7_500n);
    assert.equal(round.traded, 10n * ONE);
    assert.equal(await rounds.tokenBalance(), 100n * ONE);
    await settleRound(5_200_000n, { keepRunning: true });

    await decideRound([[a, 1_000, ONE]]);
    round = await rounds.getRound(3);
    assert.equal(round.targetHbarBps, 2_500n);
    assert.equal(round.traded, -20n * ONE);
    assert.equal(await rounds.tokenBalance(), 300n * ONE);
  });

  it("pays each agent by its Brier score against the bond-weighted average", async () => {
    await decideRound([[a, 8_000, ONE], [b, 3_000, ONE]]);
    const [settled] = await eventsIn(settleRound(5_100_000n), "Settled");
    assert.equal(settled.args.up, true);
    assert.equal(settled.args.pnl, 0n);
    assert.equal(await rounds.pending(a.address), 122_500_000n);
    assert.equal(await rounds.pending(b.address), 77_500_000n);
    assert.equal(await rounds.heldBonds(), 0n);
    assert.equal(await rounds.principal(), 40n * ONE);
    assert.equal(await repOf(a), 5_562n);
    assert.equal(await repOf(b), 4_438n);
    const [claimed] = await eventsIn(rounds.connect(a).claim(), "Claimed");
    assert.equal(claimed.args.amount, 122_500_000n);
    assert.equal(await rounds.pendingTotal(), 77_500_000n);
    await assert.rejects(rounds.connect(a).claim(), /InvalidAmount/);
  });

  it("takes the vault's loss from the bonds first, up to a fifth of them", async () => {
    await decideRound([[a, 4_000, 5n * ONE], [b, 4_000, 5n * ONE]]);
    assert.equal(await rounds.principal(), 20n * ONE);
    await router.setRateScaled(125_000n);
    const [settled] = await eventsIn(settleRound(4_900_000n), "Settled");
    assert.equal(settled.args.pnl, -4n * ONE);
    assert.equal(settled.args.coverFromBonds, 2n * ONE);
    assert.equal(await rounds.pending(a.address), 4n * ONE);
    assert.equal(await rounds.pending(b.address), 4n * ONE);
    assert.equal(await rounds.principal(), 22n * ONE);
  });

  it("covers a loss smaller than the cap in full", async () => {
    await decideRound([[a, 4_000, 5n * ONE], [b, 4_000, 5n * ONE]]);
    await router.setRateScaled(105_000n);
    const [settled] = await eventsIn(settleRound(4_900_000n), "Settled");
    assert.ok(settled.args.pnl < 0n);
    assert.equal(settled.args.coverFromBonds, -settled.args.pnl);
    assert.equal(await rounds.principal(), 20n * ONE + settled.args.coverFromBonds);
  });

  it("shares a fifth of the vault's gain with the agents, by bond", async () => {
    await decideRound([[a, 4_000, 5n * ONE], [b, 4_000, 5n * ONE]]);
    await router.setRateScaled(80_000n);
    const [settled] = await eventsIn(settleRound(4_900_000n), "Settled");
    assert.equal(settled.args.pnl, 5n * ONE);
    assert.equal(settled.args.carryToAgents, ONE);
    assert.equal(await rounds.pending(a.address), 550_000_000n);
    assert.equal(await rounds.pending(b.address), 550_000_000n);
    assert.equal(await rounds.principal(), 19n * ONE);
  });

  it("moves track records every round and shuts out an agent below the cut-off", async () => {
    for (let i = 1n; i <= 5n; i++) {
      await decideRound([[a, 1_000, ONE], [b, 9_000, ONE]]);
      await settleRound(START_PRICE - i * 100_000n, { keepRunning: true });
    }
    assert.equal(await repOf(a), 12_441n);
    assert.equal(await repOf(b), 1_639n);
    await assert.rejects(seal(b, 9_000), /Pruned/);
    await seal(a, 1_000);
  });

  it("voids a round nobody played and stops the loop", async () => {
    await moveTo(await rounds.decideAt(1));
    const halted = await eventsIn(rounds.decide(), "Halted");
    assert.equal(halted.length, 1);
    assert.equal((await rounds.getRound(1)).phase, PHASE.Voided);
    assert.equal(await rounds.running(), false);
    assert.equal(await rounds.roundCount(), 1n);
  });

  it("voids a round nobody revealed, keeps those bonds, and opens the next one", async () => {
    await seal(a, 7_000);
    await moveTo(await rounds.decideAt(1));
    await rounds.decide();
    assert.equal((await rounds.getRound(1)).phase, PHASE.Voided);
    assert.equal(await rounds.principal(), 41n * ONE);
    assert.equal(await rounds.pending(a.address), 0n);
    assert.equal(await rounds.roundCount(), 2n);
  });

  it("waits for a fresh oracle print, then gives the bonds back if none comes", async () => {
    await decideRound([[a, 5_000, ONE]]);
    const round = await rounds.getRound(1);
    await assert.rejects(rounds.settle(), /WrongPhase/);
    await moveTo(round.settleAfter);
    const deferred = await eventsIn(rounds.settle(), "SettleDeferred");
    assert.equal(deferred.length, 1);
    assert.equal((await rounds.getRound(1)).phase, PHASE.Decided);
    await moveTo(round.settleAfter + BigInt(CONFIG.maxWaitSec));
    await rounds.settle();
    assert.equal((await rounds.getRound(1)).phase, PHASE.Voided);
    assert.equal(await rounds.pending(a.address), ONE);
    assert.equal(await rounds.heldBonds(), 0n);
  });

  it("refuses to decide early, to start twice, and to move vault shares while a position is open", async () => {
    await assert.rejects(rounds.start(), /WrongPhase/);
    await assert.rejects(rounds.decide(), /WrongPhase/);
    await decideRound([[a, 5_000, ONE]]);
    await assert.rejects(rounds.connect(c).deposit({ value: ONE }), /WrongPhase/);
    await assert.rejects(rounds.connect(saver).withdraw(ONE), /WrongPhase/);
  });

  it("does not open a round when the fuel is below the floor", async () => {
    await deploy(5n * ONE);
    const halted = await eventsIn(rounds.start(), "Halted");
    assert.equal(halted[0].args.lowGas, true);
    assert.equal(await rounds.running(), false);
    assert.equal(await rounds.roundCount(), 0n);
    await owner.sendTransaction({ to: await rounds.getAddress(), value: 10n * ONE });
    await rounds.start();
    assert.equal(await rounds.roundCount(), 1n);
  });

  it("seats eight entrants per round, and a full round leaves no seat for the judge", async () => {
    const extra = others.slice(1, 7);
    for (const agent of extra) await rounds.connect(agent).join();
    const seated = [a, b, c, ...extra.slice(0, 5)];
    for (const agent of seated) await seal(agent, 6_000);
    await assert.rejects(seal(extra[5], 6_000), /RoundFull/);
    await moveTo((await rounds.getRound(1)).revealEnd);
    await assert.rejects(rounds.connect(judge).blend(6_000, { value: ONE }), /RoundFull/);
  });

  it("mints and redeems vault shares at the vault's value", async () => {
    await rounds.halt();
    await moveTo(await rounds.decideAt(1));
    await rounds.decide();
    await rounds.connect(c).deposit({ value: 10n * ONE });
    assert.equal(await rounds.shares(c.address), 10n * ONE);
    assert.equal(await rounds.worth(10n * ONE), 10n * ONE);
    await assert.rejects(rounds.connect(c).withdraw(11n * ONE), /InvalidAmount/);
    await rounds.connect(c).withdraw(10n * ONE);
    assert.equal(await rounds.principal(), 40n * ONE);
    assert.equal(await rounds.totalShares(), 40n * ONE);
  });

  it("keeps gas limits, the judge's seat, halting and spare fuel to the owner", async () => {
    await assert.rejects(rounds.connect(a).setGas(1, 1), unauthorized());
    await assert.rejects(rounds.connect(a).setAggregator(a.address), unauthorized());
    await assert.rejects(rounds.connect(a).halt(), unauthorized());
    await assert.rejects(rounds.connect(a).withdrawSpare(ONE), unauthorized());
    await assert.rejects(rounds.setGas(0, 1), /InvalidConfig/);
    await assert.rejects(rounds.withdrawSpare(31n * ONE), /InvalidAmount/);
    await rounds.setGas(4_500_000, 3_500_000);
    assert.equal((await rounds.config()).decideGas, 4_500_000n);
    await rounds.withdrawSpare(5n * ONE);
    assert.equal(await rounds.spareBalance(), 25n * ONE);
  });

  it("reports a schedule that could not be booked and still settles by hand", async () => {
    await scheduler.setForcedCodes(23, 22);
    const missed = await eventsIn(decideRound([[a, 8_000, ONE]]), "ScheduleMissed");
    assert.equal(missed.length, 1);
    assert.equal(missed[0].args.code, 23n);
    await settleRound(5_100_000n);
    assert.equal((await rounds.getRound(1)).phase, PHASE.Settled);
  });
});
