import type { Metadata } from "next";
import { OverviewView } from "@/components/overview-view";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Overview · Antera" };

export default function OverviewPage() {
  return (
    <>
      <PageHeader title="Overview" />
      <OverviewView />
    </>
  );
}
