const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { JsonRpcProvider, Wallet, Contract } = require("ethers");
const { loadEnv, resolveOperator } = require("../config/env");
const { getNetworkConfig } = require("../config/networks");
const { loadMandateFile } = require("../mandate/parser");
const { createHederaAuditBus } = require("../adapters/hedera/auditBus");
const { createAmmMarketAdapter } = require("../adapters/dex/ammMarket");
const { createEvmVaultAdapter } = require("../adapters/hedera/evmVault");
const { createMultiModelAdapter } = require("../adapters/llm/multiModel");
const { signCanonicalPayload } = require("../sdk/canonical");

loadEnv();

const ROOT_DIR = path.join(__dirname, "..", "..");
const ACCOUNTS_FILE = path.join(ROOT_DIR, ".accounts.testnet.json");
const DEPLOY_LOCAL = path.join(ROOT_DIR, ".deployments.testnet.json");
const DEPLOY_PUBLIC = path.join(ROOT_DIR, "deployments", "testnet.json");

const VAULT_ABI = [
  "function vaultPrincipal() view returns (uint256)",
  "function totalProtectedLosses() view returns (uint256)",
  "function totalNetProfit() view returns (uint256)",
  "function roundCount() view returns (uint256)",
  "function activeRoundId() view returns (uint256)",
  "function quoteBuy(uint256 nativeAmount) view returns (uint256)",
  "function getRound(uint256 roundId) view returns (tuple(uint256 id,address agent,uint256 capitalAllocated,uint256 bondLocked,uint256 tokensBought,uint256 openedAt,uint256 deadline,uint256 scheduledSecond,address scheduleAddress,uint256 confidenceBps,bytes32 thesisHash,bool open,bool settled,uint256 capitalReturned,uint256 bondSlashed,uint256 agentReward))",
  "function underwritePosition(uint256 capitalRequested,uint256 minTokensOut,uint256 horizonSec,uint256 confidenceBps,bytes32 thesisHash) payable returns (uint256)",
  "function settlePosition(uint256 roundId)",
];

const REGISTRY_ABI = [
  "function getAgent(address agent) view returns (tuple(string uaid,string metadataUri,uint256 score,uint256 wins,uint256 losses,bool registered,bool pruned))",
  "function getAllAgents() view returns (address[])",
  "function maxCapitalFor(address agent,uint256 baseUnit) view returns (uint256)",
  "function registerAgent(address agent,string uaid,string metadataUri)",
];

function readDeploymentInfo() {
  if (fs.existsSync(DEPLOY_LOCAL)) {
    return JSON.parse(fs.readFileSync(DEPLOY_LOCAL, "utf8"));
  }
  if (fs.existsSync(DEPLOY_PUBLIC)) {
    return JSON.parse(fs.readFileSync(DEPLOY_PUBLIC, "utf8"));
  }
  return null;
}

function readAgentAccounts() {
  if (!fs.existsSync(ACCOUNTS_FILE)) return {};
  return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
}

function allowedOrigins() {
  const webPort = process.env.WEB_PORT || 3000;
  const extra = (process.env.SERVICE_ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
  return new Set([`http://localhost:${webPort}`, `http://127.0.0.1:${webPort}`, ...extra]);
}

function setCorsHeaders(req, res, origins) {
  const origin = req.headers.origin;
  if (origin && origins.has(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "origin");
    res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");
  }
}

function isForeignOrigin(req, origins) {
  const origin = req.headers.origin;
  return Boolean(origin) && !origins.has(origin);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

async function startZoebiusService(port = Number(process.env.SERVICE_PORT || 4040)) {
  const startedAt = Date.now();
  const sseClients = new Set();
  const recentServiceEvents = [];

  function broadcast(type, payload = {}) {
    const event = {
      type,
      timestamp: Date.now(),
      ...payload,
    };
    recentServiceEvents.unshift(event);
    if (recentServiceEvents.length > 50) recentServiceEvents.pop();
    const frame = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of sseClients) {
      client.write(frame);
    }
    return event;
  }

  async function openLiveTestnetRound(options = {}) {
    const net = getNetworkConfig("testnet");
    const operator = resolveOperator("testnet");
    const deployment = readDeploymentInfo();
    const accounts = readAgentAccounts();

    if (!operator || !deployment?.vaultAddress || !deployment?.registryAddress) {
      throw new Error("Live testnet operator or deployment configuration missing");
    }

    const provider = new JsonRpcProvider(net.rpcUrl);
    const ownerSigner = new Wallet(operator.key, provider);
    const vaultContract = new Contract(deployment.vaultAddress, VAULT_ABI, provider);
    const registryContract = new Contract(deployment.registryAddress, REGISTRY_ABI, provider);

    const activeId = Number(await vaultContract.activeRoundId());
    if (activeId !== 0) {
      throw new Error(`Round #${activeId} is currently open on-chain; wait for 0x16b expiry`);
    }

    const vaultAdapter = createEvmVaultAdapter({
      networkConfig: net,
      provider,
      ownerSigner,
      vaultContract,
      registryContract,
    });
    const auditBus = createHederaAuditBus({
      networkConfig: net,
      operator,
      topicId: deployment.topicId,
    });
    const market = createAmmMarketAdapter({ networkConfig: net, provider });
    const model = createMultiModelAdapter();
    const mandate = loadMandateFile(path.join(ROOT_DIR, "mandates", "principal-protected.md"));

    const candidateKeys = ["quant", "meanrev", "gen2", "reckless"].filter((k) => accounts[k]?.key);
    if (candidateKeys.length === 0) {
      throw new Error("No provisioned agent accounts found in .accounts.testnet.json");
    }

    broadcast("STAGE_CHANGED", { stage: "bond", note: "Collecting sealed agent offers" });
    const snapshot = await market.getSnapshot();
    const offers = [];

    for (const roleKey of candidateKeys) {
      const creds = accounts[roleKey];
      const wallet = new Wallet(creds.key);
      const status = await vaultAdapter.getAgentStatus(wallet.address);
      if (!status.registered || status.pruned || status.maxCapitalHbar <= 0) {
        continue;
      }

      const style = roleKey === "meanrev" ? "meanrev" : "quant";
      const decision = await model.decideTrade({
        agentStyle: style,
        market: snapshot,
        intel: {
          regime: "LIVE_TESTNET_WINDOW",
          realizedVolBps: snapshot.volatilityBps,
          orderflowImbalance: 0.32,
          anomalyDetected: false,
        },
        maxCapitalHbar: Math.min(Number(options.capitalHbar || 3), status.maxCapitalHbar),
      });

      const requestedHbar = Math.min(
        Math.max(1, Number(decision.capitalHbar || options.capitalHbar || 2)),
        status.maxCapitalHbar,
        4,
      );
      const bondHbar = Number(((requestedHbar * mandate.minBondRatioBps) / 10_000).toFixed(4));
      const confidenceBps = Math.min(9_500, Math.max(5_500, Number(decision.confidenceBps || 7_600)));

      const sealed = await signCanonicalPayload(creds.key, {
        kind: "SEALED_OFFER",
        role: roleKey,
        accountId: creds.id,
        capitalHbar: requestedHbar,
        bondHbar,
        confidenceBps,
        hbarUsd: snapshot.hbarUsd,
        timestamp: Date.now(),
      });

      offers.push({
        roleKey,
        creds,
        wallet,
        status,
        capitalHbar: requestedHbar,
        bondHbar,
        confidenceBps,
        rationale: decision.rationale || `Calibrated HBAR entry at $${snapshot.hbarUsd.toFixed(4)}`,
        thesisHash: sealed.digest,
      });
    }

    if (offers.length === 0) {
      throw new Error("No active unpruned agents eligible to underwrite");
    }

    offers.sort((a, b) => b.status.score - a.status.score);
    const chosen = offers[0];
    const horizonSec = Math.max(30, Math.min(180, Number(options.horizonSec || 45)));

    const decisionReason = `Selected ${chosen.roleKey} (score ${chosen.status.score}, bond ${chosen.bondHbar} HBAR backing ${chosen.capitalHbar} HBAR)`;
    const hcsDecision = await auditBus.publish({
      type: "ALLOCATOR_DECISION",
      chosenAgent: chosen.creds.id,
      chosenAddress: chosen.wallet.address,
      capitalHbar: chosen.capitalHbar,
      bondHbar: chosen.bondHbar,
      confidenceBps: chosen.confidenceBps,
      thesisHash: chosen.thesisHash,
      reason: decisionReason,
    });

    broadcast("ALLOCATOR_DECIDED", {
      chosenRole: chosen.roleKey,
      reason: decisionReason,
      hcsSequence: hcsDecision.sequence,
    });

    broadcast("STAGE_CHANGED", { stage: "open", note: "Submitting ZoebiusVault.underwritePosition" });
    const opened = await vaultAdapter.underwrite({
      agentAddress: chosen.wallet.address,
      privateKey: chosen.creds.key,
      capitalHbar: chosen.capitalHbar,
      bondHbar: chosen.bondHbar,
      horizonSec,
      confidenceBps: chosen.confidenceBps,
      thesisHash: chosen.thesisHash,
      slippageBps: 500,
    });

    broadcast("POSITION_OPENED", {
      round: opened,
      chosenRole: chosen.roleKey,
      hcsSequence: hcsDecision.sequence,
    });

    return {
      opened,
      decisionReason,
      hcsDecision,
    };
  }

  const origins = allowedOrigins();
  const server = http.createServer(async (req, res) => {
    setCorsHeaders(req, res, origins);
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === "POST" && isForeignOrigin(req, origins)) {
      res.writeHead(403, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "origin_not_allowed" }));
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);

    if (url.pathname === "/api/health" && req.method === "GET") {
      const deployment = readDeploymentInfo();
      const op = resolveOperator("testnet");
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "zoebius-worker-service",
          uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
          hasTestnetOperator: Boolean(op),
          deployment,
          recentEvents: recentServiceEvents.slice(0, 15),
        }),
      );
      return;
    }

    if (url.pathname === "/api/stream" && req.method === "GET") {
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      res.write(`data: ${JSON.stringify({ type: "SERVICE_ONLINE", timestamp: Date.now() })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (url.pathname === "/api/live/open-round" && req.method === "POST") {
      try {
        const body = await parseBody(req);
        const result = await openLiveTestnetRound(body);
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, ...result }));
      } catch (err) {
        res.writeHead(400, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: false, error: err.shortMessage || err.message }));
      }
      return;
    }

    if (url.pathname === "/api/service/kill" && req.method === "POST") {
      broadcast("SERVICE_KILLED", { message: "Worker service shutting down for pull-the-plug test" });
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, shuttingDown: true }));
      setTimeout(() => {
        for (const c of sseClients) c.end();
        server.close(() => process.exit(0));
      }, 150);
      return;
    }

    res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "not_found" }));
  });

  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const actualPort = server.address().port;
  return {
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (require.main === module) {
  startZoebiusService().then(({ url }) => {
    console.log(`Zoebius worker service listening on ${url}`);
  });
}

module.exports = {
  startZoebiusService,
};
