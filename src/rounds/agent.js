const { ethers } = require("ethers");

const PHASE = { None: 0, Open: 1, Decided: 2, Settled: 3, Voided: 4 };
const MARGIN_SEC = 8;
const CLAIM_AT = 2n * 100_000_000n;
const GAS = { join: 150_000, commit: 200_000, reveal: 150_000, claim: 100_000, start: 2_000_000 };

function saltFor(key, contractAddress, roundId) {
  return ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["bytes32", "address", "uint256"], [key, contractAddress, roundId]));
}

async function recoverProb(rounds, roundId, address, salt, commitHash) {
  const coder = ethers.AbiCoder.defaultAbiCoder();
  for (let p = 1_000; p <= 9_000; p++) {
    const h = ethers.keccak256(coder.encode(["uint256", "address", "uint256", "bytes32"], [roundId, address, p, salt]));
    if (h === commitHash) return p;
  }
  return null;
}

function createAgent({ name, wallet, rounds, bondHbar, forecast, weibarsPerUnit, log, publish, pruneBelow }) {
  const address = wallet.address;
  const contract = rounds.connect(wallet);
  const bond = BigInt(Math.round(bondHbar * 1e8)) * weibarsPerUnit;
  const notes = new Map();
  let satOut = false;

  function sitOut() {
    if (!satOut) log(name, "pruned on the contract: sitting out");
    satOut = true;
  }

  async function send(label, txPromise) {
    const receipt = await (await txPromise).wait();
    log(name, `${label} ${receipt.hash}`);
    return receipt;
  }

  async function tryCommit(status, now, context) {
    if (now >= Number(status.commitEnd) - MARGIN_SEC) return;
    const result = await forecast(context);
    if (!result) return;
    const salt = saltFor(wallet.privateKey, rounds.target, status.roundId);
    const hash = await rounds.commitmentOf(status.roundId, address, result.probBps, salt);
    notes.set(status.roundId, result);
    await send(`commit r${status.roundId}`, contract.commit(hash, { value: bond, gasLimit: GAS.commit }));
  }

  async function tryReveal(status, now, entry) {
    if (now < Number(status.commitEnd) + 2 || now >= Number(status.revealEnd) - MARGIN_SEC) return;
    const salt = saltFor(wallet.privateKey, rounds.target, status.roundId);
    const known = notes.get(status.roundId);
    const prob = known ? known.probBps : await recoverProb(rounds, status.roundId, address, salt, entry.commitHash);
    if (prob === null) return log(name, `cannot recover forecast for r${status.roundId}`);
    await send(`reveal r${status.roundId} ${prob / 100}%`, contract.reveal(prob, salt, { gasLimit: GAS.reveal }));
    if (known) await publish({ kind: "forecast", round: Number(status.roundId), agent: name, address, probBps: prob, rationale: known.rationale, model: known.model || null, ...(known.paid ? { paid: known.paid } : {}) });
  }

  async function tick(status, now, context) {
    const me = await rounds.agents(address);
    if (!me.joined) return send("join", contract.join({ gasLimit: GAS.join }));
    if ((await rounds.pending(address)) >= CLAIM_AT) await send("claim", contract.claim({ gasLimit: GAS.claim }));
    if (Number(status.phase) !== PHASE.Open) return;
    const entry = await rounds.entryOf(status.roundId, address);
    if (entry.bond === 0n) return pruneBelow !== undefined && me.reputation < pruneBelow ? sitOut() : tryCommit(status, now, context);
    if (!entry.revealed) return tryReveal(status, now, entry);
  }

  return { name, address, tick };
}

module.exports = { createAgent, PHASE, GAS, saltFor };
