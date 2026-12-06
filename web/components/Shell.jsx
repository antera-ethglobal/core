"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { useLive, useTheme, useWallet } from "./Providers";
import { explorer, short } from "../lib/chain";
import { LIVE_COORDINATES } from "../lib/hederaDirect";
import { ROUNDS } from "../lib/rounds";

const NAV = [
  { href: "/overview/", label: "Overview" },
  { href: "/vault/", label: "Vault" },
  { href: "/rounds/", label: "Rounds" },
  { href: "/fleet/", label: "Agents" },
  { href: "/build/", label: "Build an agent" },
  { href: "/mock/", label: "Simulation" },
];

function WalletButton() {
  const { account, chainOk, available, connect } = useWallet();
  const { extras } = useLive();
  const [error, setError] = useState("");

  if (!available) {
    return (
      <a className="proof-link" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
        get a wallet ↗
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

function Brand() {
  return (
    <Link href="/" className="brand" aria-label="antera home">
      <Logo />
      <span className="testnet-tag">testnet</span>
    </Link>
  );
}

function Footer() {
  return (
    <footer className="footer-wrap">
      <div className="footer-top">
        <span className="mono">Hedera Testnet · direct Mirror Node + RPC · no keys in browser</span>
        <span className="mono">
          <a className="proof-link" href={explorer("contract", ROUNDS.contractId)} target="_blank" rel="noreferrer">
            contract {ROUNDS.contractId} ↗
          </a>{" "}
          ·{" "}
          <a className="proof-link" href={explorer("topic", ROUNDS.topicId)} target="_blank" rel="noreferrer">
            HCS {ROUNDS.topicId} ↗
          </a>{" "}
          ·{" "}
          <a className="proof-link" href={explorer("contract", ROUNDS.decisionFeedId)} target="_blank" rel="noreferrer">
            decision feed {ROUNDS.decisionFeedId} ↗
          </a>{" "}
          ·{" "}
          <a className="proof-link" href={explorer("contract", ROUNDS.reputationRegistryId)} target="_blank" rel="noreferrer">
            ERC-8004 reputation ↗
          </a>{" "}
          ·{" "}
          <a className="proof-link" href="/llms.txt" target="_blank" rel="noreferrer">
            llms.txt ↗
          </a>{" "}
          ·{" "}
          <a className="proof-link" href={LIVE_COORDINATES.githubUrl} target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
        </span>
      </div>
    </footer>
  );
}

export function PageHead({ title }) {
  const [slot, setSlot] = useState(null);
  useEffect(() => {
    setSlot(document.getElementById("page-title"));
  }, []);
  return slot ? createPortal(<h1>{title}</h1>, slot) : null;
}

export function Shell({ children }) {
  const pathname = usePathname() || "/";
  const { theme, setTheme } = useTheme();
  const { snap, loading, refresh, nowSec } = useLive();
  const ageSec = snap?.fetchedAt ? Math.max(0, Math.floor((nowSec * 1000 - snap.fetchedAt) / 1000)) : null;

  if (pathname === "/") {
    return (
      <div className="shell">
        <header className="topbar">
          <Brand />
          <nav className="nav">
            <a className="nav-link" href="#how">How it works</a>
            <Link className="nav-link" href="/build/">Build an agent</Link>
          </nav>
          <Link className="launch" href="/rounds/">Launch app</Link>
        </header>
        <main className="page">{children}</main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="nav">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-link ${(item.href === "/" ? pathname === "/" : pathname.startsWith(item.href.replace(/\/$/, ""))) ? "active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

      </aside>
      <div className="sheet">
        <header className="sheet-head">
          <div id="page-title" />
          <div className="topbar-right">
            <span className="refresh-chip">
              <span>{loading ? "reading…" : ageSec !== null ? `updated ${ageSec}s ago` : "offline"}</span>
              <button
                type="button"
                className="refresh-btn"
                title="Refresh Hedera Testnet state"
                aria-label="Refresh Hedera Testnet state"
                disabled={loading}
                onClick={() => refresh()}
              >
                ↻
              </button>
            </span>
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
        <Footer />
      </div>
    </div>
  );
}
