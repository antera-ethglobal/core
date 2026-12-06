import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { agentCardCookie, sidebarCookie } from "@/components/app-cookies";
import { AppShell } from "@/components/app-shell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  return (
    <AppShell
      defaultFolded={jar.get(sidebarCookie)?.value === "folded"}
      defaultCardHidden={jar.get(agentCardCookie)?.value === "hidden"}
    >
      {children}
    </AppShell>
  );
}
