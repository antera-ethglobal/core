import { pages } from "../../../../components/docs/pages";
import { readSource, toMarkdown } from "../../../../components/docs/source";

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const page = pages.find((p) => `${p.slug}.md` === file);
  if (!page) return new Response("Not found", { status: 404 });
  const markdown = toMarkdown(page, await readSource(page.slug), new URL(request.url).origin);
  return new Response(markdown, { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
