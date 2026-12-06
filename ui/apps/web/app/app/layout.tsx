import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { LiveProvider } from "@/components/live/data";
import { WalletProvider } from "@/components/live/wallet";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <WalletProvider>
      <LiveProvider>
        <AppShell defaultFolded={false} defaultCardHidden={false}>
          {children}
        </AppShell>
      </LiveProvider>
    </WalletProvider>
  );
}
