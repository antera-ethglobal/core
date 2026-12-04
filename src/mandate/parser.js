const fs = require("node:fs");
const { keccakCanonical } = require("../sdk/canonical");

function extractNumber(markdown, pattern, fallback) {
  const match = markdown.match(pattern);
  return match ? Number(match[1]) : fallback;
}

function compileMandateMarkdown(markdownText) {
  const minBondPct = extractNumber(markdownText, /First-Loss Bond:\s*(\d+(?:\.\d+)?)%/i, 10);
  const profitSharePct = extractNumber(markdownText, /Performance Share:\s*(\d+(?:\.\d+)?)%/i, 20);
  const maxSlippagePct = extractNumber(markdownText, /Slippage:\s*(\d+(?:\.\d+)?)%/i, 3);
  const horizonSec = extractNumber(markdownText, /Settlement Horizon:\s*(\d+)\s*seconds/i, 60);
  const pruneThreshold = extractNumber(markdownText, /Prune Score Threshold:\s*(\d+)/i, 320);
  const maxOracleAgeSec = extractNumber(markdownText, /Oracle Max Staleness:\s*(\d+)/i, 90_000);
  const gasReserveHbar = extractNumber(markdownText, /Minimum Gas Reserve:\s*(\d+(?:\.\d+)?)/i, 4);

  const compiled = {
    minBondRatioBps: Math.round(minBondPct * 100),
    agentProfitShareBps: Math.round(profitSharePct * 100),
    maxSlippageBps: Math.round(maxSlippagePct * 100),
    horizonSec,
    pruneThreshold,
    maxOracleAgeSec,
    gasReserveHbar,
  };

  const mandateHash = keccakCanonical({
    markdown: markdownText.trim(),
    compiled,
  });

  return {
    mandateHash,
    markdown: markdownText.trim(),
    ...compiled,
  };
}

function loadMandateFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return compileMandateMarkdown(raw);
}

module.exports = {
  compileMandateMarkdown,
  loadMandateFile,
};
