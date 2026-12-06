import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsArticle } from "../../../components/docs/docs-article";
import { pages } from "../../../components/docs/pages";

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => pages.find((page) => page.slug === slug && slug !== "overview");

export const dynamicParams = false;

export function generateStaticParams() {
  return pages.filter((page) => page.slug !== "overview").map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = find((await params).slug);
  return page ? { title: page.title, description: page.blurb } : {};
}

export default async function DocsPage({ params }: Props) {
  const page = find((await params).slug);
  if (!page) notFound();
  return <DocsArticle page={page} />;
}
