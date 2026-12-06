import type { Metadata } from "next";
import { AgentsView } from "@/components/agents/agents-view";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Agents · Antera" };

type Props = { searchParams: Promise<{ agent?: string }> };

export default async function AgentsPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <>
      <PageHeader title="Agents" />
      <AgentsView initialAgent={params.agent} />
    </>
  );
}
