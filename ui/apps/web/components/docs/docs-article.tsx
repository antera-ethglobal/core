import { RiArrowLeftLine, RiArrowRightLine } from "@repo/ui/icons";
import Link from "next/link";
import { type DocsPage, hrefOf, pages } from "./pages";
import { PageTools } from "./page-tools";
import { headingsOf, readSource, toMarkdown } from "./source";
import { Toc } from "./toc";

const neighbour =
  "flex flex-col gap-1 rounded-2xl p-4 inset-ring inset-ring-border transition-[box-shadow,background-color] duration-150 outline-none hover:bg-fg/[0.02] hover:inset-ring-border-strong hover:duration-0 focus-visible:outline-2 focus-visible:outline-accent forced-colors:border";

export async function DocsArticle({ page }: { page: DocsPage }) {
  const source = await readSource(page.slug);
  const { default: Body } = await import(`../../content/docs/${page.slug}.mdx`);
  const markdown = toMarkdown(page, source);
  const i = pages.indexOf(page);
  const prev = pages[i - 1];
  const next = pages[i + 1];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 xl:grid-cols-[minmax(0,1fr)_220px]">
      <main className="w-full max-w-[680px] justify-self-center py-10 pb-32">
        <header className="mb-8 border-b border-border pb-6">
          <h1 className="type-title-2 text-balance">
            {page.slug === "overview" ? "Antera documentation" : page.title}
          </h1>
          <p className="mt-2 type-body-lg text-fg-muted">{page.blurb}</p>
          <PageTools
            slug={page.slug}
            markdown={markdown}
            className="mt-3 flex-wrap gap-x-6 xl:hidden"
          />
        </header>

        <Body />

        <nav aria-label="Previous and next pages" className="mt-16 grid grid-cols-2 gap-3">
          {prev ? (
            <Link href={hrefOf(prev.slug)} className={neighbour}>
              <span className="flex items-center gap-1 type-body-sm text-fg-muted">
                <RiArrowLeftLine className="size-3.5" /> Previous
              </span>
              <span className="font-medium">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={hrefOf(next.slug)} className={`${neighbour} items-end text-right`}>
              <span className="flex items-center gap-1 type-body-sm text-fg-muted">
                Next <RiArrowRightLine className="size-3.5" />
              </span>
              <span className="font-medium">{next.title}</span>
            </Link>
          )}
        </nav>
      </main>

      <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] flex-col overflow-y-auto overscroll-contain py-10 xl:flex">
        <Toc headings={headingsOf(source)} />
        <div className="my-4 border-t border-border" />
        <PageTools slug={page.slug} markdown={markdown} className="flex-col" />
      </aside>
    </div>
  );
}
