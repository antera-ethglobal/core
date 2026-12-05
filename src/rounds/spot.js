const MINUTE = 60;
const PAGE = 1000;
const STALE_SEC = 180;

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

const SOURCES = [
  {
    name: "binance",
    page: async (from, to) => {
      const url = `https://data-api.binance.vision/api/v3/klines?symbol=HBARUSDT&interval=1m&limit=${PAGE}&startTime=${from * 1000}&endTime=${to * 1000}`;
      return (await getJson(url)).map((k) => ({ t: k[0] / 1000 + MINUTE, close: Number(k[4]) }));
    },
  },
  {
    name: "bybit",
    page: async (from, to) => {
      const url = `https://api.bybit.com/v5/market/kline?category=spot&symbol=HBARUSDT&interval=1&limit=${PAGE}&start=${from * 1000}&end=${to * 1000}`;
      const body = await getJson(url);
      if (body.retCode !== 0) throw new Error(`bybit ${body.retMsg}`);
      return body.result.list.map((k) => ({ t: Number(k[0]) / 1000 + MINUTE, close: Number(k[4]) })).reverse();
    },
  },
];

async function candlesFrom(source, from, to) {
  const rows = [];
  for (let start = from; start < to; start += PAGE * MINUTE) {
    rows.push(...(await source.page(start, Math.min(to, start + (PAGE - 1) * MINUTE))));
  }
  const closed = rows.filter((c) => c.t <= to && c.close > 0);
  if (closed.length === 0) throw new Error(`${source.name}: no candles`);
  return closed;
}

async function fetchCandles(from, to, sources = SOURCES) {
  const errors = [];
  for (const source of sources) {
    try {
      return { source: source.name, candles: await candlesFrom(source, from, to) };
    } catch (err) {
      errors.push(err.message);
    }
  }
  throw new Error(`no spot price: ${errors.join("; ")}`);
}

function closeAt(candles, time) {
  let low = 0;
  let high = candles.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (candles[mid].t <= time) low = mid + 1;
    else high = mid;
  }
  const candle = candles[low - 1];
  return candle && time - candle.t <= STALE_SEC ? candle.close : null;
}

module.exports = { fetchCandles, closeAt, SOURCES };
