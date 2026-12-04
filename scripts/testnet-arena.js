const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
const { loadEnv, resolveOperator } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { wireContainer } = require("../src/ports/interfaces");
const { loadMandateFile } = require("../src/mandate/parser");
const { createHederaAuditBus } = require("../src/adapters/hedera/auditBus");
const { createAmmMarketAdapter } = require("../src/adapters/dex/ammMarket");
const { createEvmVaultAdapter } = require("../src/adapters/hedera/evmVault");
const { createX402PaywallAdapter } = require("../src/adapters/x402/httpPaywall");
const { createEnsFleetAdapter } = require("../src/adapters/ens/ensFleet");
const { createMultiModelAdapter } = require("../src/adapters/llm/multiModel");
const { createDefaultFleet } = require("../src/agents/fleet");
const { createArenaCoordinator } = require("../src/arena/coordinator");
const { provisionTestnetAccounts } = require("./setup-accounts");

loadEnv();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveOrDeployInfrastructure(net, operator, ownerSigner, mandate, unit, outPath) {
  const RegistryFactory = await ethers.getContractFactory("AgentRegistry");
  const VaultFactory = await ethers.getContractFactory("ZoebiusVault");

  if (fs.existsSync(outPath) && process.env.FORCE_REDEPLOY !== "yes") {
    const existing = JSON.parse(fs.readFileSync(outPath, "utf8"));
    if (existing.vaultAddress && existing.registryAddress && existing.topicId) {
      const vaultContract = VaultFactory.attach(existing.vaultAddress);
      const activeId = await vaultContract.activeRoundId();
      if (activeId === 0n) {
        console.log(`Reusing deployed ZoebiusVault: ${existing.vaultAddress}`);
        const auditBus = createHederaAuditBus({
          networkConfig: net,
          operator,
          topicId: existing.topicId,
        });
        return {
          auditBus,
          topicId: existing.topicId,
          registryAddress: existing.registryAddress,
          registryContract: RegistryFactory.attach(existing.registryAddress),
          vaultAddress: existing.vaultAddress,
          vaultContract,
          depositTxHash: existing.depositTxHash,
        };
      }
    }
  }

  const auditBus = createHederaAuditBus({ networkConfig: net, operator });
  const topicId = await auditBus.ensureTopic("zoebius-first-loss-vault");
  console.log(`HCS Audit Topic: ${topicId} (${net.explorerUrl}/topic/${topicId})`);

  const registryContract = await RegistryFactory.deploy(mandate.pruneThreshold);
  await registryContract.waitForDeployment();
  const registryAddress = await registryContract.getAddress();
  console.log(`AgentRegistry deployed: ${net.explorerUrl}/contract/${registryAddress}`);

  const initialMandateStruct = {
    mandateHash: mandate.mandateHash,
    minBondRatioBps: mandate.minBondRatioBps,
    agentProfitShareBps: mandate.agentProfitShareBps,
    maxSlippageBps: 500,
    maxOracleAgeSec: mandate.maxOracleAgeSec,
    gasReserve: 4n * unit,
  };

  const vaultContract = await VaultFactory.deploy(
    net.scheduleEngine,
    net.dexRouter,
    net.priceOracle,
    net.targetToken,
    net.wrappedNative,
    registryAddress,
    unit,
    initialMandateStruct,
  );
  await vaultContract.waitForDeployment();
  const vaultAddress = await vaultContract.getAddress();
  console.log(`ZoebiusVault deployed: ${net.explorerUrl}/contract/${vaultAddress}`);

  await (await registryContract.setReporter(vaultAddress, true, { gasLimit: 300_000 })).wait();
  await (await vaultContract.associateTokens([net.targetToken, net.wrappedNative], { gasLimit: 1_800_000 })).wait();

  const depositTx = await vaultContract.depositPrincipal({
    value: 15n * unit * net.weibarsPerUnit,
    gasLimit: 300_000,
  });
  const depositReceipt = await depositTx.wait();
  console.log(`Deposited 15 HBAR principal: ${net.explorerUrl}/transaction/${depositReceipt.hash}`);

  const gasTx = await ownerSigner.sendTransaction({
    to: vaultAddress,
    value: 8n * unit * net.weibarsPerUnit,
    gasLimit: 150_000,
  });
  await gasTx.wait();
  console.log("Funded 8 HBAR schedule gas reserve");

  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        network: "testnet",
        topicId,
        topicLink: `${net.explorerUrl}/topic/${topicId}`,
        registryAddress,
        registryExplorerLink: `${net.explorerUrl}/contract/${registryAddress}`,
        vaultAddress,
        vaultExplorerLink: `${net.explorerUrl}/contract/${vaultAddress}`,
        depositTxHash: depositReceipt.hash,
      },
      null,
      2,
    ),
  );

  return {
    auditBus,
    topicId,
    registryAddress,
    registryContract,
    vaultAddress,
    vaultContract,
    depositTxHash: depositReceipt.hash,
  };
}

async function main() {
  const net = getNetworkConfig("testnet");
  const operator = resolveOperator("testnet");
  if (!operator) {
    throw new Error("Missing HEDERA_TESTNET_ID or HEDERA_TESTNET_KEY in .env");
  }

  const outPath = path.join(__dirname, "..", ".deployments.testnet.json");
  if (!fs.existsSync(outPath)) {
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          network: "testnet",
          topicId: "0.0.11724292",
          topicLink: `${net.explorerUrl}/topic/0.0.11724292`,
          registryAddress: "0xCe0e05ab4F4362B96af3a03dD4C4b232a7bc159B",
          registryExplorerLink: `${net.explorerUrl}/contract/0xCe0e05ab4F4362B96af3a03dD4C4b232a7bc159B`,
          vaultAddress: "0xF863b671B2Cb355a315121105e7D9F26eC523560",
          vaultExplorerLink: `${net.explorerUrl}/contract/0xF863b671B2Cb355a315121105e7D9F26eC523560`,
          depositTxHash: "0xfeb5c459d509c910f58fd6d64ec8f2a88bbd4cc662f4d046dd1c3973cb98ee3e",
        },
        null,
        2,
      ),
    );
  }

  const accounts = await provisionTestnetAccounts();
  const [ownerSigner] = await ethers.getSigners();
  const provider = ethers.provider;
  const unit = 10n ** BigInt(net.nativeDecimals);

  const mandate = loadMandateFile(path.join(__dirname, "..", "mandates", "principal-protected.md"));
  mandate.horizonSec = 45;

  const infra = await resolveOrDeployInfrastructure(net, operator, ownerSigner, mandate, unit, outPath);

  const accountLookup = Object.values(accounts);
  const market = createAmmMarketAdapter({ networkConfig: net, provider });
  const vault = createEvmVaultAdapter({
    networkConfig: net,
    provider,
    ownerSigner,
    vaultContract: infra.vaultContract,
    registryContract: infra.registryContract,
  });
  const naming = createEnsFleetAdapter({
    parentDomain: process.env.ENS_PARENT_DOMAIN || "alphadesk.eth",
    sepoliaRpcUrl: process.env.SEPOLIA_RPC_URL,
    sepoliaOperatorKey: process.env.SEPOLIA_OPERATOR_KEY,
    auditBus: infra.auditBus,
  });
  const paywall = createX402PaywallAdapter({
    mode: "hedera",
    networkConfig: net,
    sellerAccount: operator,
    buyerResolver: (accountId) => accountLookup.find((a) => a.id === accountId) || operator,
    feedPriceHbar: 0.02,
    alphaPriceHbar: 0.05,
    auditBus: infra.auditBus,
  });
  const model = createMultiModelAdapter();

  const container = wireContainer({
    auditBus: infra.auditBus,
    market,
    vault,
    naming,
    paywall,
    model,
  });

  try {
    const fleet = createDefaultFleet({
      container,
      accounts,
      networkName: "testnet",
    });

    const arena = createArenaCoordinator({
      container,
      mandate: { ...mandate, maxSlippageBps: 500 },
      fleet,
      networkName: "testnet",
      autoRegrow: true,
      replacementCredsResolver: async () => accounts.gen2,
      onEvent: (evt) => {
        console.log(`[LIVE ${evt.type}]`, evt.ensName || evt.label || "");
      },
    });

    await arena.bootstrap();

    paywall.setIntel({
      regime: "VOLATILITY_TRAP",
      realizedVolBps: 520,
      orderflowImbalance: -0.1,
      anomalyDetected: true,
    });

    const roundResult = await arena.runRound({
      label: "Testnet-Live-Insured-Round",
      awaitAutonomousSettlement: async (openedRound) => {
        console.log(`Waiting for autonomous Hedera 0x16b settlement at second ${openedRound.scheduledSecond}...`);
        console.log(`Schedule address: ${openedRound.scheduleExplorerLink}`);
        const maxWaitMs = 95_000;
        const started = Date.now();
        while (Date.now() - started < maxWaitMs) {
          await sleep(6_000);
          const current = await vault.formatRound(openedRound.id);
          if (current.settled) {
            console.log("Autonomous 0x16b settlement confirmed on Hedera Testnet!");
            return { ...current, settledByNetwork: true };
          }
        }
        console.log("Fallback manual settlement trigger after timeout window...");
        return vault.settle(openedRound.id);
      },
    });

    const deploymentSummary = {
      network: "testnet",
      deployedAt: new Date().toISOString(),
      topicId: infra.topicId,
      topicLink: `${net.explorerUrl}/topic/${infra.topicId}`,
      registryAddress: infra.registryAddress,
      registryExplorerLink: `${net.explorerUrl}/contract/${infra.registryAddress}`,
      vaultAddress: infra.vaultAddress,
      vaultExplorerLink: `${net.explorerUrl}/contract/${infra.vaultAddress}`,
      depositTxHash: infra.depositTxHash,
      openTxHash: roundResult.openedRound.openTxHash,
      openExplorerLink: roundResult.openedRound.openExplorerLink,
      scheduleAddress: roundResult.openedRound.scheduleAddress,
      scheduleExplorerLink: roundResult.openedRound.scheduleExplorerLink,
      settledByNetwork: Boolean(roundResult.settledRound.settledByNetwork),
      bondSlashedHbar: roundResult.settledRound.bondSlashedHbar,
      agentRewardHbar: roundResult.settledRound.agentRewardHbar,
      vaultPrincipalAfterHbar: roundResult.vaultSummary.vaultPrincipalHbar,
      prunedAgent: roundResult.updatedStatus.pruned ? roundResult.winner.ensName : null,
      regrownAgent: roundResult.regrownAgentInfo?.ensName || null,
      x402Books: await paywall.getBooks(),
    };

    fs.writeFileSync(outPath, JSON.stringify(deploymentSummary, null, 2));
    console.log("Saved live testnet evidence:", deploymentSummary);
  } finally {
    await paywall.stopServer();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
