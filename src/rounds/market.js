const { ethers } = require("ethers");

const FEED_ABI = [
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)",
  "function getRoundData(uint80) view returns (uint80,int256,uint256,uint256,uint80)",
];

function createPriceHistory(provider, feedAddress, depth = 12) {
  const feed = new ethers.Contract(feedAddress, FEED_ABI, provider);
  return async function read() {
    const decimals = Number(await feed.decimals());
    const [latestId] = await feed.latestRoundData();
    const ids = Array.from({ length: depth }, (_, i) => latestId - BigInt(depth - 1 - i));
    const rows = await Promise.all(ids.map((id) => feed.getRoundData(id).catch(() => null)));
    return rows.filter((r) => r && r[1] > 0n).map((r) => Number(r[1]) / 10 ** decimals);
  };
}

module.exports = { createPriceHistory };
