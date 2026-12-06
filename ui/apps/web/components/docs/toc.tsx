"use client";

import { cn } from "@repo/ui/cn";
import { useEffect, useState } from "react";
import type { DocsHeading } from "./source";

export function Toc({ headings }: { headings: DocsHeading[] }) {
  const [active, setActive] = useState(headings[0]?.id);

  useEffect(() => {
    const onScroll = () => {
      let current = headings[0]?.id;
      for (const { id } of headings) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 140) current = id;
      }
      const atEnd = window.innerHeight + window.scrollY >= document.body.scrollHeight - 2;
      setActive(atEnd ? headings.at(-1)?.id : current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [headings]);

  if (headings.length === 0) return null;
  return (
    <nav aria-label="On this page" className="flex flex-col">
      <span className="mb-1.5 font-medium text-fg">On this page</span>
      {headings.map((heading) => (
        <a
          key={heading.id}
          href={`#${heading.id}`}
          aria-current={heading.id === active ? "location" : undefined}
          className={cn(
            "py-1.5 text-fg-muted transition-colors duration-150 outline-none hover:text-fg hover:duration-0 focus-visible:text-fg focus-visible:underline",
            heading.level === 3 && "pl-3",
            heading.id === active && "text-accent hover:text-accent",
          )}
        >
          {heading.title}
        </a>
      ))}
    </nav>
  );
}
