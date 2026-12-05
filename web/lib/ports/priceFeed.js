const LATEST_ROUND_DATA_SELECTOR = "0xfeaf968c";
const MIRROR_RATE_PERIOD_SEC = 3600;

function parseWord(hex, wordIndex) {
  const clean = (hex || "").startsWith("0x") ? hex.slice(2) : hex || "";
  return clean.slice(wordIndex * 64, wordIndex * 64 + 64).padStart(64, "0");
}

export async function fetchMirrorExchangeRate(mirrorBaseUrl) {
  const res = await fetch(`${mirrorBaseUrl}/network/exchangerate`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Mirror exchange rate HTTP ${res.status}`);
  const data = await res.json();
  const rate = data?.current_rate;
  if (!rate?.hbar_equivalent || !rate?.cent_equivalent) {
    return { hbarUsd: null, source: "hedera-mirror", updatedAtSec: null };
  }
  const hbarUsd = Number(rate.cent_equivalent) / Number(rate.hbar_equivalent) / 100;
  const updatedAtSec = rate.expiration_time ? Number(rate.expiration_time) - MIRROR_RATE_PERIOD_SEC : null;
  return {
    hbarUsd: Number.isFinite(hbarUsd) && hbarUsd > 0 ? hbarUsd : null,
    source: "hedera-mirror",
    updatedAtSec,
  };
}

export async function fetchChainlinkFeed(rpcUrl, feedAddress) {
  if (!rpcUrl || !feedAddress) {
    return { hbarUsd: null, source: "chainlink", updatedAtSec: null };
  }
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to: feedAddress, data: LATEST_ROUND_DATA_SELECTOR }, "latest"],
    }),
  });
  if (!res.ok) throw new Error(`Chainlink RPC HTTP ${res.status}`);
  const body = await res.json();
  const hex = body?.result || "";
  if (!hex || hex === "0x") {
    return { hbarUsd: null, source: "chainlink", updatedAtSec: null };
  }
  const answer = Number(BigInt("0x" + parseWord(hex, 1)));
  const updatedAtSec = Number(BigInt("0x" + parseWord(hex, 3)));
  return {
    hbarUsd: answer > 0 ? answer / 1e8 : null,
    source: "chainlink",
    updatedAtSec: updatedAtSec > 0 ? updatedAtSec : null,
  };
}

export async function resolveHbarUsd({
  rpcUrl,
  mirrorBaseUrl,
  chainlinkAddress,
  prefer = "mirror",
}) {
  const order = prefer === "chainlink" ? ["chainlink", "mirror"] : ["mirror", "chainlink"];

  for (const kind of order) {
    try {
      const result =
        kind === "mirror"
          ? await fetchMirrorExchangeRate(mirrorBaseUrl)
          : await fetchChainlinkFeed(rpcUrl, chainlinkAddress);
      if (result?.hbarUsd && result.hbarUsd > 0) {
        return result;
      }
    } catch {
      continue;
    }
  }

  return { hbarUsd: null, source: "unavailable", updatedAtSec: null };
}
