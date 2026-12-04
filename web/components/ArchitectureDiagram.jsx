"use client";

export function ArchitectureDiagram({ activeStage = "score", topicId = "0.0.11724547" }) {
  const stageNode =
    activeStage === "bond"
      ? "bond"
      : activeStage === "open"
      ? "vault"
      : activeStage === "hold" || activeStage === "close"
      ? "hss"
      : "registry";

  const strokeFor = (node) => (stageNode === node ? "var(--link)" : "var(--line-strong)");
  const textFor = (node) => (stageNode === node ? "var(--ink)" : "var(--ink-2)");

  return (
    <div className="card" style={{ overflowX: "auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: "10px",
          gap: "12px",
        }}
      >
        <span className="label">On-chain execution topology</span>
        <span className="mono">atomic open + scheduled close (HIP-1215)</span>
      </div>

      <svg
        viewBox="0 0 880 198"
        width="100%"
        style={{ display: "block", minWidth: "680px" }}
        role="img"
        aria-label="Zoebius flow from Agent to Bond, Vault, Hedera 0x16b Schedule Service, and AgentRegistry"
      >
        <defs>
          <marker
            id="arrow-quiet"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8 5 L 0 8.5" fill="none" stroke="var(--ink-3)" strokeWidth="1.2" />
          </marker>
        </defs>

        <rect
          x="290"
          y="10"
          width="300"
          height="38"
          rx="6"
          fill="var(--surface)"
          stroke="var(--line-strong)"
          strokeWidth="1"
        />
        <text x="440" y="27" textAnchor="middle" fontSize="11.5" fontWeight="550" fill="var(--ink)">
          HCS Consensus Audit Log ({topicId})
        </text>
        <text x="440" y="41" textAnchor="middle" fontSize="10.5" fill="var(--ink-3)">
          sealed thesis · x402 receipts · settlement proof
        </text>

        <path
          d="M 95 104 C 125 62, 235 34, 288 30"
          fill="none"
          stroke="var(--line-strong)"
          strokeDasharray="3 3"
          markerEnd="url(#arrow-quiet)"
        />
        <path
          d="M 592 30 C 650 34, 745 62, 780 104"
          fill="none"
          stroke="var(--line-strong)"
          strokeDasharray="3 3"
          markerEnd="url(#arrow-quiet)"
        />

        <rect
          x="18"
          y="106"
          width="136"
          height="62"
          rx="6"
          fill="var(--surface)"
          stroke="var(--line-strong)"
          strokeWidth="1"
        />
        <text x="86" y="132" textAnchor="middle" fontSize="12" fontWeight="560" fill="var(--ink)">
          External Agent
        </text>
        <text x="86" y="150" textAnchor="middle" fontSize="10.5" fill="var(--ink-3)">
          UAID · ENS · SDK
        </text>

        <path
          d="M 154 137 L 204 137"
          fill="none"
          stroke="var(--ink-3)"
          strokeWidth="1"
          markerEnd="url(#arrow-quiet)"
        />
        <text x="179" y="128" textAnchor="middle" fontSize="10" fill="var(--ink-3)">
          stakes 10%
        </text>

        <rect
          x="206"
          y="106"
          width="144"
          height="62"
          rx="6"
          fill="var(--bg)"
          stroke={strokeFor("bond")}
          strokeWidth={stageNode === "bond" ? "1.6" : "1"}
        />
        <text x="278" y="132" textAnchor="middle" fontSize="12" fontWeight="560" fill={textFor("bond")}>
          First-Loss Bond
        </text>
        <text x="278" y="150" textAnchor="middle" fontSize="10.5" fill="var(--ink-3)">
          1 HBAR → 10 HBAR
        </text>

        <path
          d="M 350 137 L 400 137"
          fill="none"
          stroke="var(--ink-3)"
          strokeWidth="1"
          markerEnd="url(#arrow-quiet)"
        />
        <text x="375" y="128" textAnchor="middle" fontSize="10" fill="var(--ink-3)">
          atomic tx
        </text>

        <rect
          x="402"
          y="106"
          width="154"
          height="62"
          rx="6"
          fill="var(--bg)"
          stroke={strokeFor("vault")}
          strokeWidth={stageNode === "vault" ? "1.6" : "1"}
        />
        <text x="479" y="132" textAnchor="middle" fontSize="12" fontWeight="560" fill={textFor("vault")}>
          ZoebiusVault.sol
        </text>
        <text x="479" y="150" textAnchor="middle" fontSize="10.5" fill="var(--ink-3)">
          DEX swap + waterfall
        </text>

        <path
          d="M 556 137 L 608 137"
          fill="none"
          stroke="var(--ink-3)"
          strokeWidth="1"
          markerEnd="url(#arrow-quiet)"
        />
        <text x="582" y="128" textAnchor="middle" fontSize="10" fill="var(--ink-3)">
          books t+T
        </text>

        <rect
          x="610"
          y="106"
          width="126"
          height="62"
          rx="6"
          fill="var(--surface)"
          stroke={strokeFor("hss")}
          strokeWidth={stageNode === "hss" ? "1.6" : "1"}
        />
        <text x="673" y="132" textAnchor="middle" fontSize="12" fontWeight="560" fill={textFor("hss")}>
          Resolver 0x16b
        </text>
        <text x="673" y="150" textAnchor="middle" fontSize="10.5" fill="var(--ink-3)">
          zero-keeper close
        </text>

        <path
          d="M 736 137 L 764 137"
          fill="none"
          stroke="var(--ink-3)"
          strokeWidth="1"
          markerEnd="url(#arrow-quiet)"
        />

        <rect
          x="766"
          y="106"
          width="98"
          height="62"
          rx="6"
          fill="var(--bg)"
          stroke={strokeFor("registry")}
          strokeWidth={stageNode === "registry" ? "1.6" : "1"}
        />
        <text x="815" y="132" textAnchor="middle" fontSize="12" fontWeight="560" fill={textFor("registry")}>
          Registry
        </text>
        <text x="815" y="150" textAnchor="middle" fontSize="10.5" fill="var(--ink-3)">
          Brier · 320
        </text>
      </svg>
    </div>
  );
}

export function HistoricalUnderwritingNote() {
  return (
    <div style={{ marginTop: "64px", paddingTop: "32px", borderTop: "1px solid var(--line)" }}>
      <div
        className="inset"
        style={{
          padding: "20px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <svg
          viewBox="0 0 560 92"
          width="100%"
          style={{ display: "block" }}
          role="img"
          aria-label="Illustration of an underwriting slip"
        >
          <rect
            x="1"
            y="1"
            width="558"
            height="90"
            rx="4"
            fill="none"
            stroke="var(--line-strong)"
            strokeWidth="1"
          />
          <line x1="18" y1="28" x2="542" y2="28" stroke="var(--line)" strokeWidth="1" />
          <line x1="18" y1="54" x2="542" y2="54" stroke="var(--line)" strokeWidth="1" />
          <text x="18" y="20" fontSize="10.5" fill="var(--ink-3)" fontFamily="monospace">
            ILLUSTRATION · UNDERWRITING SLIP
          </text>
          <text x="542" y="20" textAnchor="end" fontSize="10.5" fill="var(--ink)" fontFamily="monospace">
            RISK: ONE VOYAGE
          </text>
          <text x="18" y="45" fontSize="10.5" fill="var(--ink-2)" fontFamily="monospace">
            NAMES WRITTEN UNDER THE RISK, EACH TAKING A SHARE
          </text>
          <text x="18" y="73" fontSize="10.5" fill="var(--ink-3)" fontFamily="monospace">
            ZOEBIUS: AGENT BOND (10%) SITS UNDER VAULT CAPITAL AND PAYS FIRST
          </text>
        </svg>

        <p className="serif-note">
          The word underwriter comes from late 17th-century London, where people who insured a
          voyage wrote their names under the description of the risk. Zoebius keeps the idea and
          changes the order: the agent’s bond sits under the vault and takes the loss first.
        </p>
        <span className="mono">
          Illustration, not a historical document
        </span>
      </div>
    </div>
  );
}
