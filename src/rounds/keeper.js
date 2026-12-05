const { PHASE, GAS } = require("./agent");

const GRACE_SEC = 120;

function createKeeper({ rounds, wallet, log }) {
  const contract = rounds.connect(wallet);
  let config = null;
  let warnedFuel = false;

  async function send(label, txPromise) {
    const receipt = await (await txPromise).wait();
    log("keeper", `${label} ${receipt.hash}`);
    return true;
  }

  async function wake() {
    if ((await rounds.spareBalance()) < config.gasFloor) {
      if (!warnedFuel) log("keeper", "fuel is below the floor, not starting a round; fund the contract");
      warnedFuel = true;
      return false;
    }
    warnedFuel = false;
    return send("loop was asleep, started a round", contract.start({ gasLimit: GAS.start }));
  }

  async function tick(status, now) {
    config ??= await rounds.config();
    const phase = Number(status.phase);
    if (!status.running && phase !== PHASE.Open && phase !== PHASE.Decided) return wake();
    if (phase === PHASE.Open && now >= Number(await rounds.decideAt(status.roundId)) + GRACE_SEC) {
      return send(`schedule missed, decide r${status.roundId} by hand`, contract.decide({ gasLimit: Number(config.decideGas) }));
    }
    if (phase === PHASE.Decided && now >= Number(status.settleAfter) + Number(config.maxWaitSec) + GRACE_SEC) {
      return send(`schedule missed, settle r${status.roundId} by hand`, contract.settle({ gasLimit: Number(config.settleGas) }));
    }
    return false;
  }

  return { tick };
}

module.exports = { createKeeper };
