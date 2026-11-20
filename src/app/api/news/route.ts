import { NextResponse } from "next/server";

export const runtime = "nodejs";

type GNewsArticle = {
  title?: string;
  description?: string;
  url?: string;
  publishedAt?: string;
  source?: { name?: string; url?: string };
};

const topics = '(cholera OR outbreak OR flood OR drought OR cyclone OR wildfire OR "breast cancer" OR "occupational health" OR "workplace safety" OR pollution)';
const localTopics = '(cholera OR outbreak OR flood OR drought OR cyclone OR "breast cancer" OR "workplace safety")';

async function fetchNews(query: string, local: boolean, key: string) {
  const url = new URL("https://gnews.io/api/v4/search");
  url.search = new URLSearchParams({ q: query, lang: "en", max: "10", sortby: "publishedAt", nullable: "description,content,image", apikey: key }).toString();
  const response = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`GNews returned ${response.status}`);
  const payload = await response.json() as { articles?: GNewsArticle[] };
  const seen = new Set<string>();
  return (payload.articles ?? []).flatMap(article => {
    const title = article.title?.trim();
    const date = article.publishedAt;
    if (!title || !date || Number.isNaN(Date.parse(date)) || !article.url || seen.has(article.url)) return [];
    if (local && !/zimbabwe|harare/i.test(`${title} ${article.description ?? ""}`)) return [];
    let href: URL;
    try { href = new URL(article.url); } catch { return []; }
    if (!['http:', 'https:'].includes(href.protocol)) return [];
    seen.add(article.url);
    return [{ title, url: href.href, date, source: article.source?.name || href.hostname, sourceCountry: "" }];
  }).slice(0, 6);
}

export async function GET() {
  const key = process.env.GNEWS_API_KEY;
  if (!key) return NextResponse.json({ global: [], local: [], globalError: true, localError: true, reason: "configuration_missing", updatedAt: new Date().toISOString() }, { status: 503 });
  const [global, local] = await Promise.allSettled([
    fetchNews(topics, false, key),
    fetchNews(`(Zimbabwe OR Harare) AND ${localTopics}`, true, key),
  ]);
  if (global.status === "rejected") console.error("Global SHE news fetch failed", global.reason);
  if (local.status === "rejected") console.error("Zimbabwe SHE news fetch failed", local.reason);
  const available = global.status === "fulfilled" || local.status === "fulfilled";
  return NextResponse.json({
    global: global.status === "fulfilled" ? global.value : [],
    local: local.status === "fulfilled" ? local.value : [],
    globalError: global.status === "rejected",
    localError: local.status === "rejected",
    reason: available ? undefined : "upstream_unavailable",
    upstreamErrors: available ? undefined : [global, local].map(result => result.status === "rejected" ? String(result.reason?.message ?? "request_failed").replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 80) : null),
    updatedAt: new Date().toISOString(),
  }, { status: available ? 200 : 503, headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=3600" } });
}

