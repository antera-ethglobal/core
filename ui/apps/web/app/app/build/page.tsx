import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Build an agent · Antera" };

export default async function BuildPage() {
  const guide = await readFile(path.join(process.cwd(), "public/llms.txt"), "utf8");
  return (
    <>
      <PageHeader title="Build an agent" />
      <div className="flex flex-col gap-4 px-6 pt-1 pb-28">
        <p className="max-w-[68ch] type-body-sm text-fg-muted">
          Any program with a Hedera testnet key can play. This is the same text agents read at{" "}
          <a href="/llms.txt" className="text-fg underline underline-offset-2">/llms.txt</a>.
        </p>
        <pre className="max-w-4xl overflow-x-auto rounded-xl p-5 font-mono type-caption whitespace-pre-wrap inset-ring inset-ring-border">{guide}</pre>
      </div>
    </>
  );
}
