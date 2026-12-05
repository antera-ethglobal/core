const assert = require("node:assert/strict");
const { ethers, network } = require("hardhat");

const ONE = 100_000_000n;
const INITIAL_RATE = 100_000n;

describe("ZoebiusVault and AgentRegistry", () => {
  let owner, quantAgent, recklessAgent, outsider;
  let scheduler, token, router, oracle, registry, vault;

  async function advanceTime(seconds) {
    await network.provider.send("evm_increaseTime", [seconds]);
    await network.provider.send("evm_mine");
  }

  async function minOutFor(capital) {
    const quoted = await vault.quoteBuy(capital);
    return (quoted * 98n) / 100n;
  }

  beforeEach(async () => {
    await network.provider.send("hardhat_reset");
    [owner, quantAgent, recklessAgent, outsider] = await ethers.getSigners();

    const Scheduler = await ethers.getContractFactory("MockScheduleEngine");
    scheduler = await Scheduler.deploy();

    const Token = await ethers.getContractFactory("MockToken");
    token = await Token.deploy();

    const Router = await ethers.getContractFactory("MockDexRouter");
    router = await Router.deploy(await token.getAddress(), outsider.address, INITIAL_RATE);
    await owner.sendTransaction({ to: await router.getAddress(), value: 500n * ONE });

    const block = await ethers.provider.getBlock("latest");
    const Oracle = await ethers.getContractFactory("MockPriceOracle");
    oracle = await Oracle.deploy(5_200_000n);
    await oracle.update(5_200_000n, block.timestamp);

    const Registry = await ethers.getContractFactory("AgentRegistry");
    registry = await Registry.deploy(320);

    const mandate = {
      mandateHash: ethers.id("principal-protected-mandate-v1"),
      minBondRatioBps: 1_000,
      agentProfitShareBps: 2_000,
      maxSlippageBps: 300,
      maxOracleAgeSec: 90_000,
      gasReserve: 2n * ONE,
    };

    const Vault = await ethers.getContractFactory("ZoebiusVault");
    vault = await Vault.deploy(
      await scheduler.getAddress(),
      await router.getAddress(),
      await oracle.getAddress(),
      await token.getAddress(),
      outsider.address,
      await registry.getAddress(),
      ONE,
      mandate,
    );

    await registry.setReporter(await vault.getAddress(), true);
    await registry.registerAgent(quantAgent.address, "uaid:aid:hedera:testnet:0.0.1001", "ens://quant.alphadesk.eth");
    await registry.registerAgent(recklessAgent.address, "uaid:aid:hedera:testnet:0.0.1002", "ens://reckless.alphadesk.eth");

    await vault.associateTokens([await token.getAddress()]);
    await vault.depositPrincipal({ value: 50n * ONE });
    await owner.sendTransaction({ to: await vault.getAddress(), value: 5n * ONE });
  });

  it("allocates 10x vault capital for 1x agent bond and settles profit autonomously", async () => {
    const capital = 5n * ONE;
    const bond = (capital * 1_000n) / 10_000n;

    await vault.connect(quantAgent).underwritePosition(
      capital,
      await minOutFor(capital),
      60,
      8_000,
      ethers.id("quant-bullish-thesis"),
      { value: bond },
    );

    const roundOpen = await vault.getRound(1);
    assert.equal(roundOpen.open, true);
    assert.equal(roundOpen.capitalAllocated, capital);
    assert.equal(roundOpen.bondLocked, bond);

    await router.setRateScaled(90_000n);
    await advanceTime(70);
    await scheduler.executeScheduled(roundOpen.scheduleAddress);

    const settled = await vault.getRound(1);
    assert.equal(settled.settled, true);
    assert.equal(settled.bondSlashed, 0n);
    assert.equal(settled.agentReward > 0n, true);
    assert.equal((await vault.vaultPrincipal()) > 50n * ONE, true);

    const profile = await registry.getAgent(quantAgent.address);
    assert.equal(profile.wins, 1n);
    assert.equal(profile.score >= 600n, true);
    assert.equal(await registry.maxCapitalFor(quantAgent.address, ONE), 12n * ONE);
  });

  it("slashes reckless agent bond on loss, keeps vault principal 100% intact, and prunes agent", async () => {
    const principalBefore = await vault.vaultPrincipal();
    const capital = 5n * ONE;
    const bond = ONE;

    await vault.connect(recklessAgent).underwritePosition(
      capital,
      await minOutFor(capital),
      60,
      9_500,
      ethers.id("reckless-hallucinated-call"),
      { value: bond },
    );

    await router.setRateScaled(110_000n);
    await advanceTime(70);

    const roundOpen = await vault.getRound(1);
    await scheduler.executeScheduled(roundOpen.scheduleAddress);

    const settled = await vault.getRound(1);
    const expectedLoss = capital - settled.capitalReturned;
    assert.equal(settled.bondSlashed, expectedLoss);
    assert.equal(await vault.vaultPrincipal(), principalBefore);
    assert.equal(await vault.totalProtectedLosses(), expectedLoss);

    const profile = await registry.getAgent(recklessAgent.address);
    assert.equal(profile.pruned, true);
    assert.equal(await registry.maxCapitalFor(recklessAgent.address, ONE), 0n);

    await assert.rejects(
      vault.connect(recklessAgent).underwritePosition(
        ONE,
        await minOutFor(ONE),
        60,
        7_000,
        ethers.id("retry-after-prune"),
        { value: ONE },
      ),
      /CapitalExceedsAllowance/,
    );
  });

  it("walks forward to find capacity when target schedule second is busy", async () => {
    const latest = await ethers.provider.getBlock("latest");
    const target = BigInt(latest.timestamp + 1 + 60 + 3);
    await scheduler.setBusySecond(target, true);
    await scheduler.setBusySecond(target + 1n, true);

    const capital = 2n * ONE;
    await vault.connect(quantAgent).underwritePosition(
      capital,
      await minOutFor(capital),
      60,
      7_500,
      ethers.id("busy-second-test"),
      { value: ONE },
    );

    const round = await vault.getRound(1);
    assert.equal(round.scheduledSecond > target, true);
  });

  it("supports early close and cancels the scheduled settlement", async () => {
    const capital = 4n * ONE;
    await vault.connect(quantAgent).underwritePosition(
      capital,
      await minOutFor(capital),
      120,
      8_500,
      ethers.id("early-close-thesis"),
      { value: ONE },
    );

    const openRound = await vault.getRound(1);
    await router.setRateScaled(92_000n);
    await vault.connect(quantAgent).closePositionEarly(1);

    const closed = await vault.getRound(1);
    assert.equal(closed.settled, true);

    await advanceTime(150);
    await assert.rejects(scheduler.executeScheduled(openRound.scheduleAddress), /Schedule inactive/);
  });

  it("enforces bond ratio, slippage floor, oracle freshness, and atomic schedule rollback", async () => {
    const capital = 5n * ONE;

    await assert.rejects(
      vault.connect(quantAgent).underwritePosition(
        capital,
        await minOutFor(capital),
        60,
        7_000,
        ethers.id("under-bonded"),
        { value: ONE / 10n },
      ),
      /InsufficientFirstLossBond/,
    );

    await assert.rejects(
      vault.connect(quantAgent).underwritePosition(
        capital,
        1n,
        60,
        7_000,
        ethers.id("loose-slippage"),
        { value: ONE },
      ),
      /SlippageTooLoose/,
    );

    await scheduler.setForcedCodes(99, 22);
    await assert.rejects(
      vault.connect(quantAgent).underwritePosition(
        capital,
        await minOutFor(capital),
        60,
        7_000,
        ethers.id("failed-schedule"),
        { value: ONE },
      ),
      /ScheduleFailed/,
    );
    assert.equal(await vault.vaultPrincipal(), 50n * ONE);

    await scheduler.setForcedCodes(22, 22);
    await advanceTime(100_000);
    await assert.rejects(
      vault.connect(quantAgent).underwritePosition(
        capital,
        await minOutFor(capital),
        60,
        7_000,
        ethers.id("stale-oracle"),
        { value: ONE },
      ),
      /StaleOrInvalidOracle/,
    );
  });

  it("rejects out-of-range confidence at entry so settlement can never be bricked", async () => {
    const capital = 2n * ONE;
    for (const confidence of [0, 4_999, 9_901, 10_000]) {
      await assert.rejects(
        vault.connect(quantAgent).underwritePosition(
          capital,
          await minOutFor(capital),
          60,
          confidence,
          ethers.id(`bad-confidence-${confidence}`),
          { value: ONE },
        ),
        /InvalidConfidence/,
      );
    }
    assert.equal(await vault.activeRoundId(), 0n);
    assert.equal(await vault.vaultPrincipal(), 50n * ONE);
  });

  it("settles and releases funds even when the reputation update fails", async () => {
    const principalBefore = await vault.vaultPrincipal();
    const capital = 5n * ONE;
    const bond = ONE;
    await vault.connect(recklessAgent).underwritePosition(
      capital,
      await minOutFor(capital),
      60,
      9_000,
      ethers.id("registry-outage"),
      { value: bond },
    );

    await registry.setReporter(await vault.getAddress(), false);
    await router.setRateScaled(110_000n);
    await advanceTime(70);

    const roundOpen = await vault.getRound(1);
    const tx = await scheduler.executeScheduled(roundOpen.scheduleAddress);
    const receipt = await tx.wait();
    const failed = receipt.logs
      .map((log) => {
        try {
          return vault.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((parsed) => parsed && parsed.name === "ReputationUpdateFailed");
    assert.ok(failed);

    const settled = await vault.getRound(1);
    assert.equal(settled.settled, true);
    assert.equal(await vault.activeRoundId(), 0n);
    assert.equal(await vault.vaultPrincipal(), principalBefore);

    await vault.connect(quantAgent).underwritePosition(
      capital,
      await minOutFor(capital),
      60,
      7_000,
      ethers.id("vault-still-usable"),
      { value: bond },
    );
    assert.equal(await vault.activeRoundId(), 2n);
  });

  it("upgrades agent capital tier after consecutive calibrated wins", async () => {
    for (let i = 0; i < 2; i++) {
      const capital = 4n * ONE;
      await vault.connect(quantAgent).underwritePosition(
        capital,
        await minOutFor(capital),
        60,
        9_000,
        ethers.id(`win-${i}`),
        { value: ONE },
      );
      await router.setRateScaled(85_000n - BigInt(i * 5_000));
      const r = await vault.getRound(i + 1);
      await advanceTime(70);
      await scheduler.executeScheduled(r.scheduleAddress);
      await router.setRateScaled(INITIAL_RATE);
    }

    const profile = await registry.getAgent(quantAgent.address);
    assert.equal(profile.score >= 600n, true);
    assert.equal(await registry.maxCapitalFor(quantAgent.address, ONE), 12n * ONE);
  });
});
