const { clampBps } = require("./forecasters");

const PARAMS = { k: 25, deadband: 0 };

function createBasis({ k, deadband } = PARAMS) {
  return function basis({ market }) {
    if (!market) return null;
    const gapText = `${(market.gap * 100).toFixed(2)}%`;
    if (Math.abs(market.gap) < deadband) return { probBps: 5_000, rationale: `live price is ${gapText} from the oracle; too small, I say 50%` };
    return {
      probBps: clampBps(5_000 + k * market.gap * 10_000),
      rationale: `live price is ${gapText} from an oracle print ${Math.round(market.ageSec / 60)} min old; I expect the oracle to catch up`,
    };
  };
}

module.exports = { createBasis, basis: createBasis(), PARAMS };
