const elPrincipal = document.getElementById("metricPrincipal");
const elProtected = document.getElementById("metricProtected");
const elProfit = document.getElementById("metricProfit");
const elX402 = document.getElementById("metricX402");
const elX402Sub = document.getElementById("metricX402Sub");
const elMandate = document.getElementById("mandateBadge");
const elMarket = document.getElementById("marketBadge");
const elFleet = document.getElementById("fleetList");
const elRounds = document.getElementById("roundsList");
const elAudit = document.getElementById("auditList");
const elTestnet = document.getElementById("testnetBanner");

function renderFleet(vaultAgents, ensFleet) {
  const byAddr = new Map((vaultAgents || []).map((a) => [a.address.toLowerCase(), a]));
  elFleet.innerHTML = (ensFleet || [])
    .map((item) => {
      const v = byAddr.get(item.ownerAddress.toLowerCase()) || { score: 500, maxCapitalHbar: 5, wins: 0, losses: 0, pruned: !item.active };
      const isPruned = v.pruned || !item.active;
      const pct = Math.min(100, Math.max(2, Math.round((v.score / 1000) * 100)));
      return `
        <div class="row-item">
          <div class="row-top">
            <strong class="mono">${item.ensName}</strong>
            <span class="pill ${isPruned ? "pruned" : "ok"}">${isPruned ? "PRUNED (0 HBAR)" : `Max Alloc: ${v.maxCapitalHbar} HBAR`}</span>
          </div>
          <div class="muted mono">${item.records["agent.registry"] || ""} | Pref: ${item.records["payment.preference"] || ""}</div>
          <div class="bar-wrap"><div class="bar-fill ${isPruned ? "pruned" : ""}" style="width:${pct}%"></div></div>
          <div class="muted">ERC-8004 Score: <strong>${v.score}/1000</strong> &middot; Wins: ${v.wins} &middot; Losses: ${v.losses}</div>
        </div>
      `;
    })
    .join("");
}

function renderRounds(rounds) {
  if (!rounds || rounds.length === 0) {
    elRounds.innerHTML = `<div class="row-item muted">No positions executed yet. Click button 1 or 2 above to run a live round.</div>`;
    return;
  }
  elRounds.innerHTML = [...rounds]
    .reverse()
    .map((r) => {
      const slashed = Number(r.bondSlashedHbar || 0);
      const reward = Number(r.agentRewardHbar || 0);
      const tag = slashed > 0
        ? `<span class="pill pruned">Bond Slashed: -${slashed.toFixed(4)} HBAR (Vault Saved)</span>`
        : `<span class="pill ok">Agent Fee: +${reward.toFixed(4)} HBAR</span>`;
      return `
        <div class="row-item">
          <div class="row-top">
            <strong>Round #${r.id} &middot; ${r.capitalHbar} HBAR Capital / ${r.bondHbar} HBAR Bond</strong>
            ${tag}
          </div>
          <div class="muted mono">Agent: ${r.agent.slice(0, 12)}... | Schedule: ${r.scheduleId || r.scheduleAddress || "0x16b"}</div>
          <div class="muted">Returned: ${r.capitalReturnedHbar} HBAR &middot; Confidence: ${(r.confidenceBps / 100).toFixed(0)}%</div>
        </div>
      `;
    })
    .join("");
}

function renderTestnetBanner(proof) {
  if (!proof || !proof.vaultAddress) {
    elTestnet.classList.add("hidden");
    return;
  }
  elTestnet.classList.remove("hidden");
  const links = [];
  if (proof.vaultExplorerLink) links.push(`<a href="${proof.vaultExplorerLink}" target="_blank">Vault Contract</a>`);
  if (proof.topicLink) links.push(`<a href="${proof.topicLink}" target="_blank">HCS Topic (${proof.topicId})</a>`);
  if (proof.openExplorerLink) links.push(`<a href="${proof.openExplorerLink}" target="_blank">Zoebius Swap Tx</a>`);
  if (proof.scheduleExplorerLink) links.push(`<a href="${proof.scheduleExplorerLink}" target="_blank">0x16b Schedule</a>`);
  const onchainText = proof.onchainVault
    ? ` | Live Chain Principal: ${proof.onchainVault.vaultPrincipalHbar} HBAR (Rounds: ${proof.onchainVault.roundCount})`
    : "";
  elTestnet.innerHTML = `<strong>Verified Hedera Testnet Deployment:</strong> ${links.join(" &middot; ")}${onchainText}`;
}

function renderAudit(logs) {
  elAudit.innerHTML = (logs || [])
    .map((entry) => {
      const p = entry.payload || {};
      const detail = p.ensName || p.mandateHash?.slice(0, 14) || p.agent || p.txId || "";
      return `
        <div class="audit-line">
          <span class="mono">#${entry.sequence} <strong>${p.type || "RECORD"}</strong> ${detail}</span>
          <span class="muted mono">${entry.consensusTimestamp || ""}</span>
        </div>
      `;
    })
    .join("");
}

function renderState(state) {
  elPrincipal.textContent = `${state.vault.vaultPrincipalHbar.toFixed(4)} HBAR`;
  elProtected.textContent = `${state.vault.totalProtectedLossesHbar.toFixed(4)} HBAR`;
  elProfit.textContent = `+${state.vault.totalNetProfitHbar.toFixed(4)} HBAR`;
  elX402.textContent = `${state.x402Books.netMarginHbar >= 0 ? "+" : ""}${state.x402Books.netMarginHbar.toFixed(4)} HBAR`;
  elX402Sub.textContent = `Rev: ${state.x402Books.totalRevenueHbar} HBAR / Exp: ${state.x402Books.totalExpenseHbar} HBAR`;
  elMandate.textContent = `Bond >= ${state.mandate.minBondRatioBps / 100}% (10x Cap)`;
  elMarket.textContent = `1 HBAR = ${state.market.tokensPerHbar} SAUCE ($${state.market.hbarUsd.toFixed(4)})`;

  renderFleet(state.vault.agents, state.ensFleet);
  renderRounds(state.vault.rounds);
  renderTestnetBanner(state.testnetProof);
  renderAudit(state.auditLogs);
}

async function loadState() {
  const res = await fetch("/api/state");
  renderState(await res.json());
}

async function postAction(button, endpoint) {
  button.disabled = true;
  try {
    const res = await fetch(endpoint, { method: "POST" });
    const body = await res.json();
    if (body.state) renderState(body.state);
  } finally {
    button.disabled = false;
  }
}

document.getElementById("btnAdverse").addEventListener("click", (e) => postAction(e.currentTarget, "/api/run-adverse"));
document.getElementById("btnProfitable").addEventListener("click", (e) => postAction(e.currentTarget, "/api/run-profitable"));
document.getElementById("btnBuyAlpha").addEventListener("click", (e) => postAction(e.currentTarget, "/api/buy-alpha"));

const sse = new EventSource("/api/stream");
sse.onmessage = () => {
  loadState();
};

loadState();
