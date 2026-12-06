"use client";

import { cn } from "@repo/ui/cn";
import { RiSearchLine } from "@repo/ui/icons";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchEntry } from "./source";

export function Search({
  index,
  open,
  onClose,
}: {
  index: SearchEntry[];
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = index
    .filter((entry) => {
      const haystack = `${entry.title} ${entry.hint} ${entry.text}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    })
    .filter((entry) => words.length > 0 || !entry.href.includes("#"))
    .map((entry) => {
      const title = entry.title.toLowerCase();
      return { entry, rank: words.every((word) => title.includes(word)) ? 0 : 1 };
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ entry }) => entry)
    .slice(0, words.length > 0 ? 8 : undefined);

  const close = () => {
    setQuery("");
    setSelected(0);
    onClose();
  };
  const pick = (entry: SearchEntry) => {
    router.push(entry.href);
    close();
  };
  const move = (step: number) => {
    const next = (selected + step + hits.length) % hits.length;
    setSelected(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Search the docs"
      onClose={close}
      onClick={(e) => e.target === dialog.current && close()}
      className="m-auto mt-[14vh] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-surface p-0 text-fg shadow-[0_24px_64px_rgb(79_1_25/0.18),0_0_0_1px_rgb(79_1_25/0.08)] backdrop:bg-rose-800/20 forced-colors:border"
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <RiSearchLine className="size-[18px] shrink-0 text-fg-muted" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="docs-search-results"
          aria-activedescendant={hits[selected] && `docs-search-${selected}`}
          aria-label="Search the docs"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && hits.length > 0) {
              e.preventDefault();
              move(1);
            } else if (e.key === "ArrowUp" && hits.length > 0) {
              e.preventDefault();
              move(-1);
            } else if (e.key === "Enter" && hits[selected]) {
              e.preventDefault();
              pick(hits[selected]);
            }
          }}
          placeholder="Search the docs"
          className="h-13 min-w-0 flex-1 bg-transparent type-body-lg outline-none placeholder:text-fg-muted/60"
        />
        <kbd className="rounded-md bg-fg/5 px-1.5 py-0.5 type-caption font-sans text-fg-muted">
          esc
        </kbd>
      </div>
      <ul
        ref={list}
        id="docs-search-results"
        role="listbox"
        className="max-h-[min(22rem,50vh)] overflow-y-auto p-2"
      >
        {hits.map((entry, i) => (
          <li
            key={entry.href}
            id={`docs-search-${i}`}
            role="option"
            aria-selected={i === selected}
            onClick={() => pick(entry)}
            onPointerMove={() => setSelected(i)}
            className={cn(
              "flex cursor-pointer scroll-my-2 items-baseline gap-3 rounded-xl px-3 py-2",
              i === selected && "bg-fg/5",
            )}
          >
            <span className="shrink-0 font-medium">{entry.title}</span>
            <span className="min-w-0 truncate text-fg-muted">{entry.text}</span>
            <span className="ml-auto shrink-0 type-body-sm text-fg-muted">{entry.hint}</span>
          </li>
        ))}
        {hits.length === 0 && (
          <li className="px-3 py-8 text-center text-fg-muted">Nothing found for "{query}"</li>
        )}
      </ul>
    </dialog>
  );
}
