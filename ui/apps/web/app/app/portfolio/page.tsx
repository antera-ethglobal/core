import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { PortfolioView } from "@/components/portfolio/portfolio-view";
import { phases } from "@/components/rounds/mock";

export const metadata: Metadata = { title: "Portfolio · Antera" };

type Props = { searchParams: Promise<{ phase?: string; empty?: string }> };

export default async function PortfolioPage({ searchParams }: Props) {
  const params = await searchParams;
  const phase = phases.find((p) => p.toLowerCase() === params.phase) ?? "Wait";
  return (
    <>
      <PageHeader title="Portfolio" />
      <PortfolioView initialPhase={phase} initialEmpty={params.empty === "1"} />
    </>
  );
}
