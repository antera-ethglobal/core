import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Overview · Antera" };

export default function OverviewPage() {
  return <PageHeader title="Overview" />;
}
