"use client";

import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/cn";
import { RiCloseLine, RiMenuLine, RiSearchLine } from "@repo/ui/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Logo } from "../logo";
import { hrefOf, nav } from "./pages";
import { Search } from "./search";
import type { SearchEntry } from "./source";

function Menu({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Docs" className="flex flex-col gap-7">
      {nav.map((group) => (
        <div key={group.group} className="flex flex-col">
          <span className="mb-1.5 font-medium text-fg">{group.group}</span>
          {group.pages.map((page) => {
            const href = hrefOf(page.slug);
            const active = pathname === href;
            return (
              <Link
                key={page.slug}
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
                className={cn(
                  "py-1.5 text-fg-muted transition-colors duration-150 outline-none hover:text-fg hover:duration-0 focus-visible:text-fg focus-visible:underline",
                  active && "font-medium text-accent hover:text-accent focus-visible:text-accent",
                )}
              >
                {page.title}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function DocsShell({ index, children }: { index: SearchEntry[]; children: ReactNode }) {
  const [searching, setSearching] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <header className="sticky top-0 z-20 border-b border-border bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-10">
          <Button
            variant="ghost"
            iconOnly
            aria-label="Open menu"
            className="-ml-2 lg:hidden"
            onClick={() => setDrawerOpen(true)}
          >
            <RiMenuLine />
          </Button>
          <Link
            href="/"
            aria-label="Antera home"
            className="rounded-md text-accent outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <Logo className="h-8 w-auto" />
          </Link>
          <Link
            href="/docs"
            className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium tracking-[0.08em] text-accent uppercase outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Docs
          </Link>
          <button
            type="button"
            aria-label="Search the docs"
            onClick={() => setSearching(true)}
            className="ml-auto flex size-9 items-center justify-center gap-2 rounded-full text-fg-muted transition-colors duration-150 outline-none hover:bg-fg/8 hover:duration-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-44 sm:justify-start sm:bg-fg/5 sm:px-3"
          >
            <RiSearchLine className="size-4 shrink-0" />
            <span className="max-sm:hidden">Search</span>
            <kbd className="ml-auto type-caption font-sans max-sm:hidden">⌘K</kbd>
          </button>
          <Button fill="var(--color-rose-800)" render={<Link href="/app" />} nativeButton={false}>
            Launch app
          </Button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1360px] grid-cols-[minmax(0,1fr)] gap-x-14 px-4 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-10">
        <div className="sticky top-16 hidden h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain py-10 lg:block">
          <Menu />
        </div>
        {children}
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-rose-800/20"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto overscroll-contain bg-canvas px-6 pt-3 pb-10">
            <Button
              variant="ghost"
              iconOnly
              aria-label="Close menu"
              className="mb-4 -ml-2 self-start"
              onClick={() => setDrawerOpen(false)}
            >
              <RiCloseLine />
            </Button>
            <Menu onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <Search index={index} open={searching} onClose={() => setSearching(false)} />
    </div>
  );
}
