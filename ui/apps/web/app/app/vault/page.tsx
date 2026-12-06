import type { Metadata } from "next";
import { VaultView } from "@/components/vault/vault-view";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Vault · Antera" };

export default function VaultPage() {
  return (
    <>
      <PageHeader title="Vault" />
      <VaultView />
    </>
  );
}
