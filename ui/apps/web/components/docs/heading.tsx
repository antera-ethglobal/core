"use client";

import { cn } from "@repo/ui/cn";
import { RiCheckLine, RiLinksLine } from "@repo/ui/icons";
import { type ReactNode, useState } from "react";
import { slugify } from "./pages";

const textOf = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return "";
};

export function Heading({
  level,
  className,
  children,
}: {
  level: 2 | 3;
  className: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const Tag = level === 2 ? "h2" : "h3";
  const id = slugify(textOf(children));
  return (
    <Tag id={id} className={cn("group/h flex scroll-mt-24 items-center gap-1.5", className)}>
      {children}
      <button
        type="button"
        aria-label={copied ? "Link copied" : "Copy link to this section"}
        onClick={() => {
          const url = new URL(window.location.href);
          url.hash = id;
          void navigator.clipboard.writeText(url.toString());
          window.history.replaceState(null, "", url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="grid size-7 shrink-0 place-items-center rounded-full font-sans text-fg-muted opacity-0 transition-opacity duration-150 outline-none group-hover/h:opacity-100 hover:bg-fg/5 hover:text-fg focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent [@media(hover:none)]:opacity-60"
      >
        {copied ? <RiCheckLine className="size-4" /> : <RiLinksLine className="size-4" />}
      </button>
    </Tag>
  );
}
