function marketLines(market) {
  if (!market) return [];
  return [
    "The Chainlink oracle publishes only after the price moves about 0.5%, so it lags the live market.",
    `Live exchange price, scaled to the oracle, is ${(market.gap * 100).toFixed(2)}% away from the last oracle print, which is ${Math.round(market.ageSec)} seconds old.`,
    "Deviation rule: a positive gap makes a higher next print more likely, a negative gap a lower one, more so when the gap is larger; with a gap near zero stay near 50%.",
  ];
}

module.exports = { marketLines };
