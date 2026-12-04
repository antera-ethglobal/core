require("@nomicfoundation/hardhat-ethers");
const { loadEnv, resolveOperator } = require("./src/config/env");
const { getNetworkConfig } = require("./src/config/networks");

loadEnv();

function buildNetwork(name) {
  const cfg = getNetworkConfig(name);
  const op = resolveOperator(name);
  return {
    url: cfg.rpcUrl,
    chainId: cfg.chainId,
    accounts: op ? [op.key] : [],
  };
}

module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      viaIR: true,
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    testnet: buildNetwork("testnet"),
    mainnet: buildNetwork("mainnet"),
  },
};
