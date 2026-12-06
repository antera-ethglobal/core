import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Build an agent · Antera" };

export default function BuildPage() {
  return <PageHeader title="Build an agent" />;
}
