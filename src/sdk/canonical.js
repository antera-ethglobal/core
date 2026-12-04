const crypto = require("node:crypto");
const { Wallet, keccak256, toUtf8Bytes, verifyMessage } = require("ethers");

function canonicalize(value) {
  if (value === null || typeof value !== "object") {
    if (typeof value === "bigint") {
      return JSON.stringify(value.toString());
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new TypeError("Canonical JSON requires finite numbers");
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort();
  const body = keys.map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`);
  return `{${body.join(",")}}`;
}

function sha256Hex(value) {
  const serialized = typeof value === "string" ? value : canonicalize(value);
  return `0x${crypto.createHash("sha256").update(serialized).digest("hex")}`;
}

function keccakCanonical(value) {
  const serialized = typeof value === "string" ? value : canonicalize(value);
  return keccak256(toUtf8Bytes(serialized));
}

async function signCanonicalPayload(privateKey, payload) {
  const wallet = new Wallet(privateKey);
  const canonical = canonicalize(payload);
  const digest = keccak256(toUtf8Bytes(canonical));
  const signature = await wallet.signMessage(digest);
  return {
    signer: wallet.address,
    digest,
    signature,
    payload,
  };
}

function verifyCanonicalEnvelope(envelope) {
  const canonical = canonicalize(envelope.payload);
  const expectedDigest = keccak256(toUtf8Bytes(canonical));
  if (expectedDigest !== envelope.digest) {
    return false;
  }
  const recovered = verifyMessage(envelope.digest, envelope.signature);
  return recovered.toLowerCase() === envelope.signer.toLowerCase();
}

module.exports = {
  canonicalize,
  sha256Hex,
  keccakCanonical,
  signCanonicalPayload,
  verifyCanonicalEnvelope,
};
