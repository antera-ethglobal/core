const NETWORKS = {
  testnet: {
    name: "testnet",
    chainId: 296,
    rpcUrl: "https://testnet.hashio.io/api",
    mirrorUrl: "https://testnet.mirrornode.hedera.com/api/v1",
    explorerUrl: "https://hashscan.io/testnet",
    scheduleEngine: "0x000000000000000000000000000000000000016b",
    priceOracle: "0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a",
    dexRouterId: "0.0.19264",
    wrappedNativeId: "0.0.15058",
    targetTokenId: "0.0.1183558",
    targetTokenSymbol: "SAUCE",
    targetTokenDecimals: 6,
    hedgeTokenId: "0.0.5449",
    nativeDecimals: 8,
    weibarsPerUnit: 10_000_000_000n,
    x402FacilitatorUrl: "https://api.testnet.blocky402.com",
  },
  mainnet: {
    name: "mainnet",
    chainId: 295,
    rpcUrl: "https://mainnet.hashio.io/api",
    mirrorUrl: "https://mainnet-public.mirrornode.hedera.com/api/v1",
    explorerUrl: "https://hashscan.io/mainnet",
    scheduleEngine: "0x000000000000000000000000000000000000016b",
    priceOracle: "0xAF685FB45C12b92b5054ccb9313e135525F9b5d5",
    dexRouterId: "0.0.3045981",
    wrappedNativeId: "0.0.1456986",
    targetTokenId: "0.0.731861",
    targetTokenSymbol: "SAUCE",
    targetTokenDecimals: 6,
    hedgeTokenId: "0.0.456858",
    nativeDecimals: 8,
    weibarsPerUnit: 10_000_000_000n,
    x402FacilitatorUrl: "https://api.blocky402.com",
  },
};

function entityIdToAddress(entityId) {
  if (entityId.startsWith("0x")) return entityId;
  const parts = entityId.split(".");
  const num = BigInt(parts[parts.length - 1]);
  return `0x${num.toString(16).padStart(40, "0")}`;
}

function getNetworkConfig(networkName = process.env.HEDERA_NETWORK || "testnet") {
  const cfg = NETWORKS[networkName];
  if (!cfg) {
    throw new Error(`Unsupported network: ${networkName}`);
  }
  return {
    ...cfg,
    dexRouter: entityIdToAddress(cfg.dexRouterId),
    wrappedNative: entityIdToAddress(cfg.wrappedNativeId),
    targetToken: entityIdToAddress(cfg.targetTokenId),
    hedgeToken: entityIdToAddress(cfg.hedgeTokenId),
  };
}

module.exports = {
  NETWORKS,
  entityIdToAddress,
  getNetworkConfig,
};
