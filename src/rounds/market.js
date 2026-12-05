const { ethers } = require("ethers");
const { fetchCandles } = require("./spot");
const { signalAt } = require("./signal");

const FEED_ABI = [
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)",
  "function getRoundData(uint80) view returns (uint80,int256,uint256,uint256,uint80)",
];
const LOOKBACK_SEC = 300;

function createPrintHistory(provider, feedAddress, depth = 12) {
  const feed = new ethers.Contract(feedAddress, FEED_ABI, provider);
  return async function read() {
    const decimals = Number(await feed.decimals());
    const [latestId] = await feed.latestRoundData();
    const ids = Array.from({ length: depth }, (_, i) => latestId - BigInt(depth - 1 - i));
    const rows = await Promise.all(ids.map((id) => feed.getRoundData(id).catch(() => null)));
    return rows.filter((r) => r && r[1] > 0n).map((r) => ({ t: Number(r[3]), price: Number(r[1]) / 10 ** decimals }));
  };
}

function createPriceHistory(provider, feedAddress, depth) {
  const read = createPrintHistory(provider, feedAddress, depth);
  return async () => (await read()).map((p) => p.price);
}

async function marketAt(prints, now, fetch = fetchCandles) {
  if (prints.length === 0) return null;
  const { source, candles } = await fetch(prints[0].t - LOOKBACK_SEC, now);
  const signal = signalAt(prints, candles, now);
  return signal && { ...signal, source };
}

module.exports = { createPriceHistory, createPrintHistory, marketAt };
