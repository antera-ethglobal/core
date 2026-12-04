const PORT_SPECS = {
  AuditBusPort: ["publish", "readMessages"],
  MarketPort: ["getSnapshot", "quoteBuy", "quoteSell"],
  VaultPort: ["registerAgent", "getVaultSummary", "getAgentStatus", "underwrite", "settle"],
  NamingPort: ["registerSubname", "pruneSubname", "resolveSubname", "listFleet"],
  PaywallPort: ["purchaseFeed", "recordSale", "getBooks"],
  ModelPort: ["decideTrade"],
};

function assertPort(portName, implementation) {
  const required = PORT_SPECS[portName];
  if (!required) {
    throw new Error(`Unknown port specification: ${portName}`);
  }
  if (!implementation || typeof implementation !== "object") {
    throw new Error(`${portName} implementation must be an object`);
  }
  for (const method of required) {
    if (typeof implementation[method] !== "function") {
      throw new Error(`${portName} missing required method: ${method}`);
    }
  }
  return implementation;
}

function wireContainer(ports) {
  return {
    auditBus: assertPort("AuditBusPort", ports.auditBus),
    market: assertPort("MarketPort", ports.market),
    vault: assertPort("VaultPort", ports.vault),
    naming: assertPort("NamingPort", ports.naming),
    paywall: assertPort("PaywallPort", ports.paywall),
    model: assertPort("ModelPort", ports.model),
  };
}

module.exports = {
  PORT_SPECS,
  assertPort,
  wireContainer,
};
