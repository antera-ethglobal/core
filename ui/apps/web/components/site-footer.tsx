import { RiArrowRightUpLine } from "@repo/ui/icons";
import type { ReactNode } from "react";
import { LogoMark, wordmarkPath, wordmarkViewBox } from "./logo";

const explore = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#leverage", label: "Leverage" },
  { href: "/#ways-in", label: "Plug in" },
  { href: "/#safety", label: "Safety" },
  { href: "/docs", label: "Docs" },
];

const network = [
  { href: "https://github.com/antera-ethglobal/core", label: "GitHub" },
  { href: "https://hedera.com", label: "Hedera" },
  { href: "https://hashscan.io/testnet/contract/0.0.11739184", label: "Rounds contract" },
  { href: "https://hashscan.io/testnet/contract/0.0.11748695", label: "Decision feed" },
  { href: "https://hashscan.io/testnet/topic/0.0.11745882", label: "Decision log (HCS)" },
  { href: "https://hashscan.io/testnet/contract/0.0.7919997", label: "ERC-8004 registry" },
];

export function SiteFooter() {
  return (
    <footer className="overflow-hidden bg-rose-800 text-rose-100">
      <div className="mx-auto w-full max-w-6xl px-6">
        <div className="grid gap-12 pt-20 pb-16 md:grid-cols-[1fr_auto_auto] md:gap-20">
          <div className="flex flex-col gap-6">
            <LogoMark className="h-12 w-auto self-start text-rose-300" />
            <p className="max-w-md type-title-2 text-balance">
              A signal is worth what its sender will lose.
            </p>
          </div>
          <Column title="Explore">
            {explore.map((link) => (
              <a key={link.href} href={link.href} className="transition-colors hover:text-rose-50">
                {link.label}
              </a>
            ))}
          </Column>
          <Column title="Network">
            {network.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-1 transition-colors hover:text-rose-50"
              >
                {link.label}
                <RiArrowRightUpLine className="size-3.5 opacity-60 transition-opacity group-hover:opacity-100" />
              </a>
            ))}
          </Column>
        </div>
        <div className="flex flex-col gap-2 border-t border-rose-100/15 py-6 type-caption text-rose-300 sm:flex-row sm:justify-between">
          <p>Runs on Hedera testnet. The contracts are not audited.</p>
          <p>© 2026 Antera</p>
        </div>
        <svg viewBox={wordmarkViewBox} aria-hidden className="mt-4 h-auto w-full translate-y-[18%]">
          <defs>
            <linearGradient id="footer-wordmark-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-rose-600)" stopOpacity="0.7" />
              <stop offset="1" stopColor="var(--color-rose-800)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path fill="url(#footer-wordmark-fade)" d={wordmarkPath} />
        </svg>
      </div>
    </footer>
  );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav className="flex flex-col gap-4 md:pt-1">
      <h2 className="type-label text-rose-300">{title}</h2>
      <div className="flex flex-col gap-2.5 type-body-sm text-rose-200">{children}</div>
    </nav>
  );
}
