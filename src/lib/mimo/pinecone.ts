import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
export type LibrarySource = { id: string; title: string; href: string; reference: string };
export const pineconeConfigured = () => process.env.PINECONE_ENABLED === "true" &&
  Boolean(process.env.PINECONE_API_KEY?.trim() && process.env.PINECONE_INDEX_HOST?.trim());
export function fingerprint(markdown: string) { return createHash("sha256").update(markdown).digest("hex"); }
export function namespace(org: string, kind: "library" | "records" = "library") {
  if (!/^[a-f0-9-]{36}$/i.test(org)) throw Error("Invalid workspace");
  return "sheiqpro-" + kind + "-" + org.toLowerCase();
}
export async function pineconeRequest(org: string, action: "upsert" | "search" | "delete", body: unknown, kind: "library" | "records" = "library") {
  const host = new URL(process.env.PINECONE_INDEX_HOST?.startsWith("https://")
    ? process.env.PINECONE_INDEX_HOST : "https://" + process.env.PINECONE_INDEX_HOST);
  if (host.protocol !== "https:" || !host.hostname.endsWith(".pinecone.io") || host.username ||
      host.password || host.port || host.pathname !== "/" || host.search || host.hash) throw Error("Invalid retrieval host");
  const response = await fetch(host.origin + "/namespaces/" + encodeURIComponent(namespace(org, kind)) + "/documents/" + action, {
    method: "POST", headers: { "Api-Key": process.env.PINECONE_API_KEY!, "Content-Type": "application/json", "X-Pinecone-Api-Version": "2026-07" },
    body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(action === "search" ? 5000 : 12000),
  });
  if (response.status === 404 && action === "delete") return {};
  if (!response.ok) { console.warn("mimo_retrieval_provider_failure", { operation: action, status: response.status }); throw Error("Document retrieval is temporarily unavailable"); }
  return response.status === 204 ? {} : response.json();
}
type Match = { _score?: number; document_id?: string; version?: string; offset?: number };
export async function retrieveLibraryContext(client: SupabaseClient, org: string, query: string) {
  if (!pineconeConfigured()) return { context: "", sources: [] as LibrarySource[], state: "disabled" as const };
  try {
    const response = await pineconeRequest(org, "search", {
      top_k: 10, score_by: [{ type: "embed", fields: ["chunk_text"], query: query.slice(0, 2000) }],
      include_fields: ["document_id", "version", "offset"],
    });
    const matches: Match[] = Array.isArray(response.matches) ? response.matches : [];
    const candidates = matches.filter(m => typeof m.document_id === "string" && /^[a-f0-9-]{36}$/i.test(m.document_id) &&
      typeof m.version === "string" && Number.isInteger(m.offset) && m.offset! >= 0 && typeof m._score === "number" && m._score >= 0.25);
    const ids = [...new Set(candidates.map(m => m.document_id!))];
    if (!ids.length) return { context: "", sources: [] as LibrarySource[], state: "empty" as const };
    // Fetch source text through the requesting user's RLS client. Never send Pinecone's stored text to the model.
    const { data, error } = await client.from("converted_documents").select("id,filename,markdown,warning")
      .eq("organization_id", org).eq("status", "ready").is("deleted_at", null).in("id", ids);
    if (error) throw error;
    const sections: string[] = [], sources: LibrarySource[] = [];
    const versions = new Map<string, string>();
    for (const match of candidates) {
      const doc = data?.find(d => d.id === match.document_id);
      if (!doc || typeof doc.markdown !== "string") continue;
      const hash = versions.get(doc.id) ?? fingerprint(doc.markdown); versions.set(doc.id, hash);
      if (match.version !== hash || match.offset! >= doc.markdown.length) continue;
      const reference = "Library " + (sections.length + 1);
      const href = "/library?document=" + encodeURIComponent(doc.id);
      const title = String(doc.filename).slice(0, 255);
      sections.push(JSON.stringify({ reference, title, href, warning: String(doc.warning ?? "").slice(0, 400),
        excerpt: doc.markdown.slice(match.offset, match.offset! + 2400) }));
      sources.push({ id: doc.id, title, href, reference });
      if (sections.length >= 4) break;
    }
    return { context: sections.join("\n"), sources, state: sections.length ? "ready" as const : "empty" as const };
  } catch {
    console.warn("mimo_retrieval_unavailable", { reason: "provider_or_source_unavailable" });
    return { context: "", sources: [] as LibrarySource[], state: "unavailable" as const };
  }
}
