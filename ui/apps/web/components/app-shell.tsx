"use client";

import { Button } from "@repo/ui/button";
import { RiMenuLine } from "@repo/ui/icons";
import { type ReactNode, useState } from "react";
import { AppSidebar } from "./app-sidebar";
import { agentCardCookie, setCookie, sidebarCookie } from "./app-cookies";
import { Logo } from "./logo";

export function AppShell({
  children,
  defaultFolded,
  defaultCardHidden,
}: {
  children: ReactNode;
  defaultFolded: boolean;
  defaultCardHidden: boolean;
}) {
  const [folded, setFolded] = useState(defaultFolded);
  const [cardHidden, setCardHidden] = useState(defaultCardHidden);
  const hideCard = () => {
    setCardHidden(true);
    setCookie(agentCardCookie, "hidden");
  };
  const [drawerOpen, setDrawerOpen] = useState(false);

  const toggle = () => {
    const next = !folded;
    setFolded(next);
    setCookie(sidebarCookie, next ? "folded" : "open");
  };

  return (
    <div data-app-shell className="flex min-h-dvh bg-neutral-100 text-fg">
      <aside
        data-folded={folded || undefined}
        className="group/side sticky top-0 z-20 hidden h-dvh w-64 shrink-0 overflow-hidden transition-[width] duration-280 ease-[cubic-bezier(0.32,0.72,0,1)] data-folded:w-16 data-folded:duration-220 motion-reduce:transition-none md:block"
      >
        <AppSidebar
          cardHidden={cardHidden}
          onHideCard={hideCard}
          folded={folded}
          onToggle={toggle}
          toggleLabel={folded ? "Expand sidebar" : "Collapse sidebar"}
        />
      </aside>
      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-rose-800/20"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="group/side absolute inset-y-0 left-0 w-64 bg-neutral-100">
            <AppSidebar
              cardHidden={cardHidden}
              onHideCard={hideCard}
              folded={false}
              onToggle={() => setDrawerOpen(false)}
              toggleLabel="Close menu"
              onNavigate={() => setDrawerOpen(false)}
            />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col px-2 pt-2 md:pl-0">
        <div className="flex flex-1 flex-col rounded-t-2xl bg-surface shadow-[0_1px_3px_rgb(79_1_25/0.06),0_0_0_1px_rgb(79_1_25/0.05)]">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 md:hidden">
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="Menu"
              onClick={() => setDrawerOpen(true)}
            >
              <RiMenuLine />
            </Button>
            <Logo className="h-6 w-auto text-rose-800" />
          </header>
          <main className="flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}
