import { NextResponse } from "next/server";

export const runtime = "nodejs";

type GdeltArticle = {
  url?: string;
  title?: string;
  seendate?: string;
  domain?: string;
  sourcecountry?: string;
};

const topics = '("cholera" OR "disease outbreak" OR "pandemic" OR "flood" OR "drought" OR "wildfire" OR "cyclone" OR "earthquake" OR "heatwave" OR "breast cancer" OR "mental health campaign" OR "workplace safety" OR "occupational health" OR "air pollution")';
const relevant = /cholera|outbreak|pandemic|flood|drought|wildfire|cyclone|earthquake|heatwave|breast cancer|mental health campaign|workplace safety|occupational health|air pollution/i;

function articleDate(value: string | undefined): string | null {
  if (!value || !/^\d{8}T\d{6}Z$/.test(value)) return null;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

async function fetchNews(query: string) {
  const url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  url.search = new URLSearchParams({ query, mode: "ArtList", format: "json", sort: "DateDesc", timespan: "7d", maxrecords: "75" }).toString();
  const response = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`GDELT returned ${response.status}`);
  const payload = await response.json() as { articles?: GdeltArticle[] };
  const seen = new Set<string>();
  return (payload.articles ?? []).flatMap(article => {
    const title = article.title?.trim();
    const date = articleDate(article.seendate);
    if (!title || !relevant.test(title) || !date || !article.url || seen.has(article.url)) return [];
    let href: URL;
    try { href = new URL(article.url); } catch { return []; }
    if (!['http:', 'https:'].includes(href.protocol)) return [];
    seen.add(article.url);
    return [{ title, url: href.href, date, source: article.domain || href.hostname, sourceCountry: article.sourcecountry || "" }];
  }).slice(0, 6);
}

export async function GET() {
  const [global, local] = await Promise.allSettled([
    fetchNews(topics),
    fetchNews(`Zimbabwe ${topics}`),
  ]);
  if (global.status === "rejected") console.error("Global SHE news fetch failed", global.reason);
  if (local.status === "rejected") console.error("Zimbabwe SHE news fetch failed", local.reason);
  const available = global.status === "fulfilled" || local.status === "fulfilled";
  return NextResponse.json({
    global: global.status === "fulfilled" ? global.value : [],
    local: local.status === "fulfilled" ? local.value : [],
    globalError: global.status === "rejected",
    localError: local.status === "rejected",
    updatedAt: new Date().toISOString(),
  }, { status: available ? 200 : 503, headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
}

