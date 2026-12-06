import { readFile } from "node:fs/promises";
import path from "node:path";
import { type DocsPage, hrefOf, pages, slugify } from "./pages";

export type DocsHeading = { id: string; title: string; level: 2 | 3 };
export type SearchEntry = { href: string; title: string; hint: string; text: string };

export const readSource = (slug: string) =>
  readFile(path.join(process.cwd(), "content/docs", `${slug}.mdx`), "utf8");

export function headingsOf(source: string): DocsHeading[] {
  const headings: DocsHeading[] = [];
  let inCode = false;
  for (const line of source.split("\n")) {
    if (line.startsWith("```")) inCode = !inCode;
    const match = !inCode && /^(##|###) (.+)$/.exec(line);
    if (match) {
      const title = match[2]!.replace(/[*_`]/g, "").trim();
      headings.push({ id: slugify(title), title, level: match[1] === "##" ? 2 : 3 });
    }
  }
  return headings;
}

export function toMarkdown(page: DocsPage, source: string, origin = "") {
  const body = source
    .replace(/<Cards pages="([^"]+)" \/>/g, (_, slugs: string) =>
      slugs
        .split(" ")
        .map((slug) => {
          const target = pages.find((p) => p.slug === slug)!;
          return `- [${target.title}](${hrefOf(slug)}): ${target.blurb}`;
        })
        .join("\n"),
    )
    .replace(/<Callout>\s*([\s\S]*?)\s*<\/Callout>/g, (_, text: string) =>
      text
        .split("\n")
        .map((line) => `> ${line.trim()}`)
        .join("\n"),
    )
    .replace(/^<[A-Z][^>]*\/>\n/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\]\(\//g, `](${origin}/`)
    .trim();
  return `# ${page.title}\n\n${body}\n`;
}

export async function searchIndex(): Promise<SearchEntry[]> {
  const sources = await Promise.all(pages.map((page) => readSource(page.slug)));
  return [
    ...pages.map((page) => ({
      href: hrefOf(page.slug),
      title: page.title,
      hint: page.group,
      text: page.blurb,
    })),
    ...pages.flatMap((page, i) =>
      headingsOf(sources[i]!).map((heading) => ({
        href: `${hrefOf(page.slug)}#${heading.id}`,
        title: heading.title,
        hint: page.title,
        text: "",
      })),
    ),
  ];
}
