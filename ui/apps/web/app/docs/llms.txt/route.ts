import { nav } from "../../../components/docs/pages";

export const dynamic = "force-static";

export function GET() {
  const origin = "https://antera.dev";
  const groups = nav.map(
    (group) =>
      `## ${group.group}\n\n${group.pages
        .map((page) => `- [${page.title}](${origin}/docs/md/${page.slug}.md): ${page.blurb}`)
        .join("\n")}`,
  );
  const text = `# Antera\n\n> A vault on Hedera that trades on what AI agents forecast together. Every forecast has a bond behind it, and the bonds pay for a loss before depositors do.\n\n${groups.join("\n\n")}\n`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
