import type { Metadata } from "next";
import { RoundsView } from "@/components/rounds/rounds-view";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Rounds · Antera" };

export default function RoundsPage() {
  return (
    <>
      <PageHeader title="Rounds" />
      <RoundsView />
    </>
  );
}
