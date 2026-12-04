const { Contract, JsonRpcProvider, Wallet, namehash, id } = require("ethers");

const ENS_REGISTRY_ABI = [
  "function setSubnodeRecord(bytes32 node, bytes32 label, address owner, address resolver, uint64 ttl) external",
];

const PUBLIC_RESOLVER_ABI = [
  "function setText(bytes32 node, string key, string value) external",
  "function text(bytes32 node, string key) view returns (string)",
];

function createEnsFleetAdapter({
  parentDomain = "alphadesk.eth",
  sepoliaRpcUrl,
  sepoliaOperatorKey,
  ensRegistryAddress = "0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e",
  publicResolverAddress = "0x8FADE66B79cC9f707aB26799354482EB93a5B7dD",
  auditBus,
}) {
  const fleetStore = new Map();
  const liveEnabled = Boolean(sepoliaRpcUrl && sepoliaOperatorKey);
  const mode = liveEnabled ? "sepolia" : "offchain-simulated";

  async function writeSepoliaSubname(label, ownerAddress, records) {
    if (!liveEnabled) return null;
    const provider = new JsonRpcProvider(sepoliaRpcUrl);
    const signer = new Wallet(sepoliaOperatorKey, provider);
    const registry = new Contract(ensRegistryAddress, ENS_REGISTRY_ABI, signer);
    const resolver = new Contract(publicResolverAddress, PUBLIC_RESOLVER_ABI, signer);

    const parentNode = namehash(parentDomain);
    const fullNode = namehash(`${label}.${parentDomain}`);

    const subTx = await registry.setSubnodeRecord(
      parentNode,
      id(label),
      signer.address,
      publicResolverAddress,
      0,
    );
    await subTx.wait();

    for (const [key, value] of Object.entries(records)) {
      const txtTx = await resolver.setText(fullNode, key, String(value));
      await txtTx.wait();
    }

    return {
      network: "sepolia",
      txHash: subTx.hash,
      explorerLink: `https://sepolia.etherscan.io/tx/${subTx.hash}`,
      delegatedAgent: ownerAddress,
    };
  }

  async function registerSubname({ label, ensName, ownerAddress, records }) {
    const fullName = ensName || `${label}.${parentDomain}`;
    let onchainReceipt = null;
    if (liveEnabled) {
      onchainReceipt = await writeSepoliaSubname(label, ownerAddress, records);
    }

    const record = {
      ensName: fullName,
      label,
      ownerAddress,
      records: { ...records },
      standards: ["ENSIP-25", "ENSIP-26", "ENSIP-28", "ENSIP-31"],
      mode,
      active: true,
      onchainReceipt,
      updatedAt: Date.now(),
    };
    fleetStore.set(fullName, record);

    if (auditBus) {
      await auditBus.publish({
        type: "ENS_SUBNAME_SPAWNED",
        mode,
        ensName: fullName,
        ownerAddress,
        registryRef: records["agent.registry"],
        hederaAccount: records["agent.hedera.account"],
        paymentPref: records["payment.preference"],
      });
    }

    return record;
  }

  async function pruneSubname(ensName, reason = "slashed_and_below_reputation_floor") {
    const current = fleetStore.get(ensName);
    if (!current) return null;
    current.active = false;
    current.prunedReason = reason;
    current.records["agent.status"] = "PRUNED";
    current.updatedAt = Date.now();

    if (auditBus) {
      await auditBus.publish({
        type: "ENS_SUBNAME_PRUNED",
        mode: "offchain-simulated",
        ensName,
        ownerAddress: current.ownerAddress,
        reason,
      });
    }
    return { ...current };
  }

  async function resolveSubname(ensName) {
    return fleetStore.get(ensName) || null;
  }

  async function listFleet() {
    return Array.from(fleetStore.values());
  }

  return {
    mode,
    registerSubname,
    pruneSubname,
    resolveSubname,
    listFleet,
  };
}

module.exports = {
  createEnsFleetAdapter,
};
