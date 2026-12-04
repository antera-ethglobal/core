import { LIVE_COORDINATES } from "./hederaDirect";

const TINYBARS_PER_HBAR = 100_000_000n;
const WEIBARS_PER_TINYBAR = 10_000_000_000n;
const PRUNE_THRESHOLD = 320;

const SEL = {
  owner: "0x8da5cb5b",
  mandate: "0x39b1b96d",
  pendingWithdrawals: "0xf3f43703",
  spareGasBalance: "0xea941e1c",
  depositPrincipal: "0xecc38817",
  withdrawPrincipal: "0x658e28a4",
  claimPending: "0x03a9f06e",
  registerAgent: "0x7216fe48",
};

export const TIERS = [
  { min: 0, cap: 0, label: "pruned" },
  { min: PRUNE_THRESHOLD, cap: 5, label: "starter" },
  { min: 600, cap: 12, label: "proven" },
  { min: 800, cap: 25, label: "trusted" },
];

export function tierFor(score, pruned) {
  if (pruned || score < PRUNE_THRESHOLD) return { ...TIERS[0], next: null };
  for (let i = TIERS.length - 1; i >= 1; i -= 1) {
    if (score >= TIERS[i].min) return { ...TIERS[i], next: TIERS[i + 1] || null };
  }
  return { ...TIERS[1], next: TIERS[2] };
}

export { PRUNE_THRESHOLD };

function word(hex, i) {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  return clean.slice(i * 64, i * 64 + 64).padStart(64, "0");
}

function pad(hexNoPrefix) {
  return hexNoPrefix.padStart(64, "0");
}

function tinyToHbar(bigTiny) {
  return Number(bigTiny) / Number(TINYBARS_PER_HBAR);
}

export function hbarToTiny(hbar) {
  const [whole, frac = ""] = String(hbar).split(".");
  return BigInt(whole || "0") * TINYBARS_PER_HBAR + BigInt((frac + "00000000").slice(0, 8));
}

async function rpc(method, params) {
  const res = await fetch(LIVE_COORDINATES.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || "RPC error");
  return body.result;
}

function call(data) {
  return rpc("eth_call", [{ to: LIVE_COORDINATES.vaultAddress, data }, "latest"]);
}

export async function fetchVaultExtras() {
  const [ownerHex, mandateHex, spareHex] = await Promise.all([
    call(SEL.owner),
    call(SEL.mandate),
    call(SEL.spareGasBalance),
  ]);
  return {
    owner: "0x" + word(ownerHex, 0).slice(24),
    mandate: {
      mandateHash: "0x" + word(mandateHex, 0),
      minBondRatioBps: Number(BigInt("0x" + word(mandateHex, 1))),
      agentProfitShareBps: Number(BigInt("0x" + word(mandateHex, 2))),
      maxSlippageBps: Number(BigInt("0x" + word(mandateHex, 3))),
      maxOracleAgeSec: Number(BigInt("0x" + word(mandateHex, 4))),
      gasReserveHbar: tinyToHbar(BigInt("0x" + word(mandateHex, 5))),
    },
    spareGasHbar: tinyToHbar(BigInt("0x" + word(spareHex, 0))),
    prunedBelow: PRUNE_THRESHOLD,
  };
}

export async function fetchPendingHbar(address) {
  const hex = await call(SEL.pendingWithdrawals + pad(address.slice(2).toLowerCase()));
  return tinyToHbar(BigInt("0x" + word(hex, 0)));
}

function encodeString(str) {
  const bytes = new TextEncoder().encode(str);
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64 || 0, "0");
  return pad(bytes.length.toString(16)) + padded;
}

export const encode = {
  depositPrincipal: () => SEL.depositPrincipal,
  withdrawPrincipal: (hbar) => SEL.withdrawPrincipal + pad(hbarToTiny(hbar).toString(16)),
  claimPending: () => SEL.claimPending,
  registerAgent: (agent, uaid, metadataUri) => {
    const a = encodeString(uaid);
    const b = encodeString(metadataUri);
    const headBytes = 3 * 32;
    return (
      SEL.registerAgent +
      pad(agent.slice(2).toLowerCase()) +
      pad(headBytes.toString(16)) +
      pad((headBytes + a.length / 2).toString(16)) +
      a +
      b
    );
  },
};

export function hbarToWeiHex(hbar) {
  return "0x" + (hbarToTiny(hbar) * WEIBARS_PER_TINYBAR).toString(16);
}

export async function waitForReceipt(txHash, timeoutMs = 60_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const receipt = await rpc("eth_getTransactionReceipt", [txHash]).catch(() => null);
    if (receipt) return { ok: receipt.status === "0x1", receipt };
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Timed out waiting for the transaction");
}

export function short(addr, head = 6, tail = 4) {
  if (!addr) return "";
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function explorer(kind, id) {
  return `${LIVE_COORDINATES.explorerBaseUrl}/${kind}/${id}`;
}
