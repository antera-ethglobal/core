import { DocsArticle } from "../../components/docs/docs-article";
import { pages } from "../../components/docs/pages";

export default function DocsOverview() {
  return <DocsArticle page={pages[0]!} />;
}
