const { ethers } = require("ethers");

const FEED_ABI = [
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)",
  "function getRoundData(uint80) view returns (uint80,int256,uint256,uint256,uint80)",
];
const BATCH = 20;
const ATTEMPTS = 4;

async function retry(task) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (err) {
      if (attempt >= ATTEMPTS) throw err;
      await new Promise((r) => setTimeout(r, attempt * 1_000));
    }
  }
}

async function fetchPrints(provider, feedAddress, count) {
  const feed = new ethers.Contract(feedAddress, FEED_ABI, provider);
  const decimals = Number(await feed.decimals());
  const [latestId] = await feed.latestRoundData();
  const prints = [];
  for (let offset = count - 1; offset >= 0; offset -= BATCH) {
    const size = Math.min(BATCH, offset + 1);
    const rows = await Promise.all(Array.from({ length: size }, (_, i) => retry(() => feed.getRoundData(latestId - BigInt(offset - i)))));
    prints.push(...rows.filter((r) => r[1] > 0n).map((r) => ({ t: Number(r[3]), price: Number(r[1]) / 10 ** decimals })));
  }
  return prints;
}

module.exports = { fetchPrints };
