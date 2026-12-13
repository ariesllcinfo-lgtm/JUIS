// src/pages/llms.txt.ts
//
// llms.txt は robots.txt やsitemap.xmlとは別に、LLM/アンサーエンジン向けに
// 「このサイトで重要なページはここ」を人間可読なMarkdownで示す案内ファイル。
// クロール許可の仕組みではなく、あくまで推奨リストなのでrobots.txtと役割を分けている。
// articlesの内容に応じてビルド時に自動生成されるため、記事を追加しても手動更新は不要。

import type { APIRoute } from "astro";
import { getArticles } from "../lib/articles";
import { getArticleUrl } from "../lib/getArticleUrl";

export const GET: APIRoute = async ({ site }) => {
  const base = site?.toString().replace(/\/$/, "") ?? "https://johoku.acta.jp";

  let items: any[] = [];
  try {
    const res = { contents: await getArticles() };
    items = res.contents;
  } catch (error) {
    console.error("llms.txt: articlesの取得に失敗しました", error);
  }

  const section = (label: string, typeName: string, max = 20) => {
    const list = items.filter((i) => i.type?.includes(typeName)).slice(0, max);
    if (list.length === 0) return "";
    const lines = list.map((i) => `- [${i.title}](${base}${getArticleUrl(i)})`).join("\n");
    return `## ${label}\n\n${lines}\n`;
  };

  const body = `# JOHOKU 城北大学構想 (JOHOKU Education & Research Project)

> 独立した教育・研究構想。学部構想、科目構想、記事、電子図書館を掲載。認可大学・学位授与・学生募集を示さない。

## 主要ページ

- [ホーム](${base}/)
- [記事・コラム](${base}/articles/)
- [大学紹介](${base}/about/)
- [学部・大学院](${base}/academics/)
- [シラバス一覧](${base}/academics/syllabus/)
- [教育・研究](${base}/research/)
- [入試情報](${base}/admissions/)
- [就職・キャリア支援](${base}/career/)
- [教員採用情報](${base}/about/recruitment/)

${section("お知らせ (News)", "News")}
${section("Topics", "Topics")}
${section("教員紹介", "教員紹介")}
${section("附属機関", "附属機関")}
${section("出版物", "出版物")}
`.replace(/\n{3,}/g, "\n\n");

  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
