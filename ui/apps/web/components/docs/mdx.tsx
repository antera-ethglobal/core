import { RiInformationLine } from "@repo/ui/icons";
import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { ReactNode } from "react";
import { Heading } from "./heading";
import { hrefOf, pages } from "./pages";

function Callout({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 flex gap-3 rounded-xl bg-accent-soft/60 px-4 py-3.5 type-body text-accent [&_a]:decoration-accent/40 [&_p]:m-0 [&_p]:type-body [&_p]:text-accent">
      <RiInformationLine className="mt-0.5 size-[18px] shrink-0" />
      <div>{children}</div>
    </div>
  );
}

function Cards({ pages: slugs }: { pages: string }) {
  return (
    <div className="my-5 grid gap-3 sm:grid-cols-2">
      {slugs.split(" ").map((slug) => {
        const page = pages.find((p) => p.slug === slug)!;
        return (
          <Link
            key={slug}
            href={hrefOf(slug)}
            className="flex items-center gap-4 rounded-2xl bg-surface p-4 inset-ring inset-ring-border transition-[box-shadow,background-color] duration-150 outline-none hover:bg-fg/[0.02] hover:inset-ring-border-strong hover:duration-0 focus-visible:outline-2 focus-visible:outline-accent forced-colors:border"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              <page.icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-medium text-fg">{page.title}</span>
              <span className="text-fg-muted">{page.blurb}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function VaultRange() {
  return (
    <figure className="my-7 rounded-2xl bg-fg/[0.035] px-6 pt-8 pb-5">
      <div
        role="img"
        aria-label="A scale from 0 to 100% HBAR. The vault's range from 25% to 75% is marked, with an example target at 66%."
        className="relative mx-auto h-16 w-full max-w-md"
      >
        <div className="absolute inset-x-0 top-7 h-2 rounded-full bg-fg/8" />
        <div className="absolute top-7 right-1/4 left-1/4 h-2 rounded-full bg-rose-300" />
        <div className="absolute top-5 left-1/2 h-6 w-px bg-fg/30" />
        <div className="absolute top-[22px] left-[66%] size-[18px] -translate-x-1/2 rounded-full bg-accent ring-4 ring-neutral-100" />
        <div className="absolute top-0 left-[66%] -translate-x-1/2 type-caption whitespace-nowrap text-accent">
          Target 66%
        </div>
        {[25, 50, 75].map((n) => (
          <div
            key={n}
            style={{ left: `${n}%` }}
            className="absolute bottom-0 -translate-x-1/2 type-caption text-fg-muted tabular-nums"
          >
            {n}%
          </div>
        ))}
      </div>
      <figcaption className="mt-4 text-center type-body-sm text-fg-muted">
        The vault's HBAR share never leaves the 25–75% range
      </figcaption>
    </figure>
  );
}

export const components: MDXComponents = {
  h2: (props) => <Heading level={2} className="mt-14 mb-4 type-title-3 text-fg" {...props} />,
  h3: (props) => (
    <Heading
      level={3}
      className="mt-9 mb-3 font-serif text-[1.25rem] leading-tight tracking-[-0.01em] text-fg"
      {...props}
    />
  ),
  p: (props) => <p className="mb-4 type-body-lg text-pretty text-fg" {...props} />,
  strong: (props) => <strong className="font-medium" {...props} />,
  a: ({ href = "", ...props }) => {
    const className =
      "text-accent underline decoration-accent/30 decoration-1 underline-offset-[3px] transition-[text-decoration-color] duration-150 hover:decoration-accent hover:duration-0";
    return href.startsWith("/") && !href.includes(".") ? (
      <Link href={href} className={className} {...props} />
    ) : (
      <a href={href} className={className} {...props} />
    );
  },
  ul: (props) => (
    <ul
      className="mb-4 flex list-disc flex-col gap-1.5 pl-5 type-body-lg text-fg marker:text-rose-400"
      {...props}
    />
  ),
  ol: (props) => (
    <ol
      className="mb-4 flex list-decimal flex-col gap-2.5 pl-5 type-body-lg text-fg marker:text-fg-muted marker:tabular-nums"
      {...props}
    />
  ),
  li: (props) => <li className="pl-1 text-pretty" {...props} />,
  table: (props) => (
    <div className="my-6 overflow-x-auto">
      <table className="w-full border-collapse type-body tabular-nums" {...props} />
    </div>
  ),
  th: (props) => (
    <th
      className="border-b border-border-strong py-2.5 pr-6 text-left font-medium whitespace-nowrap text-fg"
      {...props}
    />
  ),
  td: (props) => (
    <td className="border-b border-border py-2.5 pr-6 align-top text-fg-muted" {...props} />
  ),
  pre: (props) => (
    <pre
      className="my-5 overflow-x-auto rounded-xl bg-fg/[0.035] px-4 py-3.5 font-mono text-[0.9375rem] leading-relaxed text-fg [&_code]:bg-transparent [&_code]:p-0"
      {...props}
    />
  ),
  code: (props) => (
    <code className="rounded-md bg-fg/5 px-1.5 py-0.5 font-mono text-[0.875em]" {...props} />
  ),
  Callout,
  Cards,
  VaultRange,
};
