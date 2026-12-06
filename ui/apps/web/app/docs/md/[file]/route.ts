import { pages } from "../../../../components/docs/pages";
import { readSource, toMarkdown } from "../../../../components/docs/source";

export const dynamic = "force-static";

export const generateStaticParams = () => pages.map((page) => ({ file: `${page.slug}.md` }));

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const page = pages.find((p) => `${p.slug}.md` === file);
  if (!page) return new Response("Not found", { status: 404 });
  const markdown = toMarkdown(page, await readSource(page.slug), "https://antera.dev");
  return new Response(markdown, { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
