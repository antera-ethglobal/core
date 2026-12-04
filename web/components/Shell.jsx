"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLive, useTheme, useWallet } from "./Providers";
import { explorer, short } from "../lib/chain";
import { LIVE_COORDINATES } from "../lib/hederaDirect";

const NAV = [
  { href: "/vault/", label: "Vault" },
  { href: "/agents/", label: "Agents" },
  { href: "/connect/", label: "Connect an agent" },
  { href: "/lab/", label: "Lab" },
];

function WalletButton() {
  const { account, chainOk, available, connect } = useWallet();
  const { extras } = useLive();
  const [error, setError] = useState("");

  if (!available) {
    return (
      <a className="proof-link" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
        no wallet ↗
      </a>
    );
  }

  if (account) {
    const role = extras?.owner && account === extras.owner.toLowerCase() ? "owner" : "";
    return (
      <span className="wallet-chip" title={account}>
        <span className={`pulse-dot ${chainOk ? "" : "idle"}`} />
        {short(account)}
        {role ? <span className="wallet-role">{role}</span> : null}
        {!chainOk ? <span className="wallet-role warn">wrong network</span> : null}
      </span>
    );
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
      {error ? <span className="mono" style={{ color: "var(--loss)" }}>{error}</span> : null}
      <button
        type="button"
        className="btn-ghost"
        style={{ padding: "4px 12px" }}
        onClick={() => connect().catch((e) => setError(e.message.slice(0, 60)))}
      >
        Connect wallet
      </button>
    </span>
  );
}

export function Shell({ children }) {
  const pathname = usePathname() || "/";
  const { theme, setTheme } = useTheme();

  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/" className="brand">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <rect x="1.5" y="1.5" width="15" height="15" rx="3.5" stroke="var(--ink)" strokeWidth="1.3" />
            <line x1="5.5" y1="1.5" x2="5.5" y2="16.5" stroke="var(--ink)" strokeWidth="1.3" />
          </svg>
          <span>Zoebius</span>
          <span className="testnet-tag">testnet</span>
        </Link>

        <nav className="nav">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-link ${pathname.startsWith(item.href.replace(/\/$/, "")) ? "active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="topbar-right">
          <WalletButton />
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: "4px 10px" }}
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? "Dark" : "Light"}
          </button>
        </div>
      </header>

      <main className="page">{children}</main>

      <footer className="footer">
        <span className="mono">Hedera Testnet · no real funds</span>
        <span className="mono">
          <a className="proof-link" href={explorer("contract", LIVE_COORDINATES.vaultAddress)} target="_blank" rel="noreferrer">
            vault {short(LIVE_COORDINATES.vaultAddress)} ↗
          </a>{" "}
          ·{" "}
          <a className="proof-link" href={explorer("topic", LIVE_COORDINATES.topicId)} target="_blank" rel="noreferrer">
            HCS {LIVE_COORDINATES.topicId} ↗
          </a>
        </span>
      </footer>
    </div>
  );
}
