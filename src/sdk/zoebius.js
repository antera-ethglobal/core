const { Wallet } = require("ethers");
const { signCanonicalPayload } = require("./canonical");

function buildUaid(networkName, accountId) {
  return `uaid:aid:hedera:${networkName}:${accountId}`;
}

function createUnderwrittenAgent(options) {
  const {
    name,
    label,
    accountId,
    privateKey,
    networkName = "testnet",
    parentDomain = "alphadesk.eth",
    capabilities = ["defi-underwriter", "amm-slippage-pricing"],
    preferredAsset = "HBAR",
    strategyFn,
    container,
  } = options;

  if (typeof strategyFn !== "function") {
    throw new Error("strategyFn must be a function");
  }

  const wallet = new Wallet(privateKey);
  const uaid = buildUaid(networkName, accountId);
  const ensName = `${label || name.toLowerCase()}.${parentDomain}`;

  async function onboard() {
    const consentEnvelope = await signCanonicalPayload(privateKey, {
      standard: "ENSIP-28",
      ensName,
      hederaAccountId: accountId,
      evmAddress: wallet.address,
      chainId: networkName === "mainnet" ? 295 : 296,
    });

    const namingReceipt = await container.naming.registerSubname({
      label: label || name.toLowerCase(),
      ensName,
      ownerAddress: wallet.address,
      records: {
        "agent.registry": `erc8004:${uaid}`,
        "agent.capabilities": capabilities.join(","),
        "agent.hedera.account": accountId,
        "agent.hedera.consent": consentEnvelope.signature,
        "payment.preference": `hedera:${networkName}:${preferredAsset}`,
      },
    });

    const vaultReg = await container.vault.registerAgent({
      agentAddress: wallet.address,
      uaid,
      metadataUri: `ens://${ensName}`,
    });

    const hcsReceipt = await container.auditBus.publish({
      type: "AGENT_REGISTERED",
      standard: "HCS-14",
      uaid,
      ensName,
      accountId,
      address: wallet.address,
      capabilities,
    });

    return {
      uaid,
      ensName,
      address: wallet.address,
      namingReceipt,
      vaultReg,
      hcsReceipt,
    };
  }

  async function evaluateAndPropose(mandate) {
    const status = await container.vault.getAgentStatus(wallet.address);
    if (!status.registered || status.pruned || status.maxCapitalHbar <= 0) {
      return { skipped: true, reason: "agent_inactive_or_pruned", status };
    }

    const paidIntel = await container.paywall.purchaseFeed({
      buyerAccountId: accountId,
      buyerAddress: wallet.address,
      feedName: "volatility-and-depth",
    });

    const marketSnapshot = await container.market.getSnapshot();
    const proposal = await strategyFn({
      agentName: name,
      status,
      market: marketSnapshot,
      intel: paidIntel.data,
      mandate,
      model: container.model,
    });

    if (!proposal || !proposal.shouldEnter) {
      return { skipped: true, reason: proposal?.reason || "pass", status };
    }

    const cappedCapitalHbar = Math.min(proposal.capitalHbar, status.maxCapitalHbar);
    const bondHbar = Number(((cappedCapitalHbar * mandate.minBondRatioBps) / 10_000).toFixed(4));

    const envelope = await signCanonicalPayload(privateKey, {
      type: "UNDERWRITE_THESIS",
      uaid,
      ensName,
      capitalHbar: cappedCapitalHbar,
      bondHbar,
      confidenceBps: proposal.confidenceBps,
      horizonSec: mandate.horizonSec,
      rationale: proposal.rationale,
      modelSource: proposal.modelSource || "custom",
      entryPriceUsd: marketSnapshot.hbarUsd,
      poolSpotRate: marketSnapshot.tokensPerHbar,
      timestamp: Date.now(),
    });

    const auditReceipt = await container.auditBus.publish({
      type: "THESIS_COMMITTED",
      uaid,
      ensName,
      signer: envelope.signer,
      thesisHash: envelope.digest,
      signature: envelope.signature,
      capitalHbar: cappedCapitalHbar,
      bondHbar,
      confidenceBps: proposal.confidenceBps,
      rationale: proposal.rationale,
      modelSource: proposal.modelSource || "custom",
    });

    return {
      skipped: false,
      agentName: name,
      uaid,
      ensName,
      accountId,
      address: wallet.address,
      privateKey,
      capitalHbar: cappedCapitalHbar,
      bondHbar,
      confidenceBps: proposal.confidenceBps,
      rationale: proposal.rationale,
      modelSource: proposal.modelSource || "custom",
      thesisHash: envelope.digest,
      envelope,
      auditReceipt,
      feedReceipt: paidIntel.receipt,
    };
  }

  async function executeUnderwrite(preparedProposal, mandate) {
    return container.vault.underwrite({
      agentAddress: wallet.address,
      privateKey,
      capitalHbar: preparedProposal.capitalHbar,
      bondHbar: preparedProposal.bondHbar,
      horizonSec: mandate.horizonSec,
      confidenceBps: preparedProposal.confidenceBps,
      thesisHash: preparedProposal.thesisHash,
      slippageBps: mandate.maxSlippageBps,
    });
  }

  return {
    name,
    uaid,
    ensName,
    accountId,
    address: wallet.address,
    onboard,
    evaluateAndPropose,
    executeUnderwrite,
  };
}

module.exports = {
  buildUaid,
  createUnderwrittenAgent,
};
