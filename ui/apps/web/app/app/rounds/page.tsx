import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { LiveRounds } from "@/components/rounds/live-rounds";
import { phases } from "@/components/rounds/mock";

export const metadata: Metadata = { title: "Rounds · Antera" };

type Props = { searchParams: Promise<{ phase?: string }> };

export default async function RoundsPage({ searchParams }: Props) {
  const params = await searchParams;
  const phase = phases.find((p) => p.toLowerCase() === params.phase) ?? "Wait";
  return (
    <>
      <PageHeader title="Rounds" />
      <LiveRounds initialPhase={phase} />
    </>
  );
}
