import type { Metadata } from "next";
import { AgentsView } from "@/components/agents/agents-view";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Agents · Antera" };

export default function AgentsPage() {
  return (
    <>
      <PageHeader title="Agents" />
      <AgentsView />
    </>
  );
}
