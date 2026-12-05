const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { JsonRpcProvider, Contract, Wallet } = require("ethers");
const { loadEnv, resolveOperator } = require("../config/env");
const { getNetworkConfig } = require("../config/networks");
const { wireContainer } = require("../ports/interfaces");
const { loadMandateFile } = require("../mandate/parser");
const { createMemoryAuditBus, createMemoryMarket, createMemoryVault } = require("../adapters/memory");
const { createX402PaywallAdapter } = require("../adapters/x402/httpPaywall");
const { createEnsFleetAdapter } = require("../adapters/ens/ensFleet");
const { createMultiModelAdapter } = require("../adapters/llm/multiModel");
const { createDefaultFleet } = require("../agents/fleet");
const { createArenaCoordinator } = require("../arena/coordinator");

loadEnv();

const PUBLIC_DIR = path.join(__dirname, "public");
const DEPLOYMENT_FILE = path.join(__dirname, "..", "..", ".deployments.testnet.json");
const COMMITTED_DEPLOYMENT_FILE = path.join(__dirname, "..", "..", "deployments", "testnet.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

async function createSandboxRuntime(onEvent) {
  const mandate = loadMandateFile(path.join(__dirname, "..", "..", "mandates", "principal-protected.md"));
  const auditBus = createMemoryAuditBus();
  const market = createMemoryMarket({ hbarUsd: 0.0524, tokensPerHbar: 56.6, volatilityBps: 160 });
  const vault = createMemoryVault({ initialPrincipalHbar: 50, pruneThreshold: mandate.pruneThreshold, market });
  const naming = createEnsFleetAdapter({ parentDomain: process.env.ENS_PARENT_DOMAIN || "alphadesk.eth", auditBus });
  const paywall = createX402PaywallAdapter({
    mode: "simulated",
    sellerAccount: { id: "0.0.9001" },
    feedPriceHbar: 0.02,
    alphaPriceHbar: 0.06,
    auditBus,
  });
  const model = createMultiModelAdapter();

  const container = wireContainer({
    auditBus,
    market,
    vault,
    naming,
    paywall,
    model,
  });

  const fleet = createDefaultFleet({ container, accounts: {} });
  const arena = createArenaCoordinator({
    container,
    mandate,
    fleet,
    autoRegrow: true,
    onEvent,
  });

  await arena.bootstrap();

  return {
    mandate,
    container,
    arena,
  };
}

async function readLiveTestnetDeployment() {
  const activeFile = fs.existsSync(DEPLOYMENT_FILE)
    ? DEPLOYMENT_FILE
    : fs.existsSync(COMMITTED_DEPLOYMENT_FILE)
      ? COMMITTED_DEPLOYMENT_FILE
      : null;
  if (!activeFile) {
    return null;
  }
  const saved = JSON.parse(fs.readFileSync(activeFile, "utf8"));
  const net = getNetworkConfig("testnet");
  let mirrorMessages = [];
  if (saved.topicId) {
    try {
      const res = await fetch(`${net.mirrorUrl}/topics/${saved.topicId}/messages?limit=30&order=desc`);
      if (res.ok) {
        const body = await res.json();
        mirrorMessages = (body.messages || []).map((m) => {
          const text = Buffer.from(m.message, "base64").toString("utf8");
          let parsed = text;
          try {
            parsed = JSON.parse(text);
          } catch {}
          return {
            sequence: Number(m.sequence_number),
            consensusTimestamp: m.consensus_timestamp,
            payload: parsed,
          };
        });
      }
    } catch {}
  }

  let onchainVault = null;
  const op = resolveOperator("testnet");
  if (saved.vaultAddress && op) {
    try {
      const provider = new JsonRpcProvider(net.rpcUrl);
      const vaultAbi = [
        "function vaultPrincipal() view returns (uint256)",
        "function totalProtectedLosses() view returns (uint256)",
        "function totalNetProfit() view returns (uint256)",
        "function roundCount() view returns (uint256)",
      ];
      const contract = new Contract(saved.vaultAddress, vaultAbi, new Wallet(op.key, provider));
      const [p, l, g, r] = await Promise.all([
        contract.vaultPrincipal(),
        contract.totalProtectedLosses(),
        contract.totalNetProfit(),
        contract.roundCount(),
      ]);
      onchainVault = {
        vaultPrincipalHbar: Number(p) / 1e8,
        totalProtectedLossesHbar: Number(l) / 1e8,
        totalNetProfitHbar: Number(g) / 1e8,
        roundCount: Number(r),
      };
    } catch {}
  }

  return {
    ...saved,
    onchainVault,
    mirrorMessages,
  };
}

async function startDashboardServer(port = Number(process.env.PORT || 4040)) {
  const sseClients = new Set();
  const recentEvents = [];

  function broadcast(event) {
    recentEvents.unshift(event);
    if (recentEvents.length > 60) recentEvents.pop();
    const frame = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of sseClients) {
      res.write(frame);
    }
  }

  const runtime = await createSandboxRuntime(broadcast);

  async function buildStateSnapshot() {
    const [vaultSummary, fleetRecords, books, auditLogs, marketSnapshot, testnetProof] = await Promise.all([
      runtime.container.vault.getVaultSummary(),
      runtime.container.naming.listFleet(),
      runtime.container.paywall.getBooks(),
      runtime.container.auditBus.readMessages(),
      runtime.container.market.getSnapshot(),
      readLiveTestnetDeployment(),
    ]);

    return {
      mandate: runtime.mandate,
      market: marketSnapshot,
      vault: vaultSummary,
      ensFleet: fleetRecords,
      x402Books: books,
      auditLogs: auditLogs.slice(-25).reverse(),
      recentEvents: recentEvents.slice(0, 25),
      testnetProof,
    };
  }

  function sendJson(res, status, payload) {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(payload));
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (url.pathname === "/api/stream") {
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      res.write(`data: ${JSON.stringify({ type: "CONNECTED", timestamp: Date.now() })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (url.pathname === "/api/state" && req.method === "GET") {
      sendJson(res, 200, await buildStateSnapshot());
      return;
    }

    if (url.pathname === "/api/run-adverse" && req.method === "POST") {
      runtime.container.market.setMarketState({ tokensPerHbar: 56.6, volatilityBps: 480 });
      runtime.container.paywall.setIntel({
        regime: "ORACLE_DIVERGENCE_TRAP",
        realizedVolBps: 510,
        orderflowImbalance: -0.08,
        anomalyDetected: true,
      });
      const outcome = await runtime.arena.runRound({
        label: "adverse-volatility-shock",
        afterOpenHook: async () => {
          runtime.container.market.setMarketState({ tokensPerHbar: 60.8 });
        },
      });
      sendJson(res, 200, { ok: true, outcome, state: await buildStateSnapshot() });
      return;
    }

    if (url.pathname === "/api/run-profitable" && req.method === "POST") {
      runtime.container.market.setMarketState({ tokensPerHbar: 56.6, volatilityBps: 135 });
      runtime.container.paywall.setIntel({
        regime: "LIQUID_ACCUMULATION",
        realizedVolBps: 125,
        orderflowImbalance: 0.48,
        anomalyDetected: false,
      });
      const outcome = await runtime.arena.runRound({
        label: "clean-momentum-expansion",
        afterOpenHook: async () => {
          runtime.container.market.setMarketState({ tokensPerHbar: 52.1 });
        },
      });
      sendJson(res, 200, { ok: true, outcome, state: await buildStateSnapshot() });
      return;
    }

    if (url.pathname === "/api/buy-alpha" && req.method === "POST") {
      const receipt = await runtime.container.paywall.recordSale({
        buyerAccountId: "0.0.external.desk",
        sellerAccountId: "0.0.1001",
        amountHbar: 0.06,
        endpoint: "/alpha/latest",
      });
      broadcast({ type: "X402_ALPHA_SOLD", timestamp: Date.now(), receipt });
      sendJson(res, 200, { ok: true, receipt, state: await buildStateSnapshot() });
      return;
    }

    const filePath = url.pathname === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, url.pathname);
    if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { "content-type": MIME_TYPES[ext] || "application/octet-stream" });
      res.end(fs.readFileSync(filePath));
      return;
    }

    sendJson(res, 404, { error: "not_found" });
  });

  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const actualPort = server.address().port;
  return {
    server,
    url: `http://127.0.0.1:${actualPort}`,
    close: async () => {
      await runtime.container.paywall.stopServer();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

if (require.main === module) {
  startDashboardServer().then(({ url }) => {
    console.log(`Zoebius Control Tower running at ${url}`);
  });
}

module.exports = {
  startDashboardServer,
};
