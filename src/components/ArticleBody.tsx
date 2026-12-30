import { articleBodyToHtml } from "@/lib/articleHtml";

export function ArticleBody({ source }: { source: string }) {
  const html = articleBodyToHtml(source);
  if (!html) return null;
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
