"use client";

import { cn } from "@repo/ui/cn";
import { RiArrowRightUpLine, RiCheckLine, RiFileCopyLine, RiMarkdownLine } from "@repo/ui/icons";
import { useState } from "react";

const tool =
  "flex items-center gap-2.5 py-1.5 text-left text-fg-muted transition-colors duration-150 outline-none hover:text-fg hover:duration-0 focus-visible:text-fg focus-visible:underline";

export function PageTools({
  slug,
  markdown,
  className,
}: {
  slug: string;
  markdown: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={cn("flex", className)}>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(markdown);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className={tool}
      >
        {copied ? <RiCheckLine className="size-4" /> : <RiFileCopyLine className="size-4" />}
        {copied ? "Copied" : "Copy for LLMs"}
      </button>
      <a href={`/docs/md/${slug}.md`} target="_blank" rel="noreferrer" className={tool}>
        <RiMarkdownLine className="size-4" />
        View as Markdown
        <RiArrowRightUpLine className="ml-auto size-3.5" />
      </a>
    </div>
  );
}
