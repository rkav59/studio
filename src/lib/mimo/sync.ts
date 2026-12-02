import "server-only";
import { billingDb } from "@/lib/billing/server";
import { fingerprint, pineconeConfigured, pineconeRequest } from "./pinecone";
export async function syncLibraryDocuments(org?: string, documentId?: string) {
  if (!pineconeConfigured()) return { configured: false, processed: 0 };
  const db = billingDb(), now = new Date().toISOString();
  let query = db.from("mimo_document_index_queue").select("*").eq("pending", true)
    .lte("lease_until", now).order("updated_at").limit(documentId ? 1 : 3);
  if (org) query = query.eq("organization_id", org);
  if (documentId) query = query.eq("document_id", documentId);
  const { data: jobs, error } = await query;
  if (error) throw error;
  let processed = 0;
  const started = Date.now();
  for (const job of jobs ?? []) {
    if (Date.now() - started > 20000) break;
    const claim = await db.from("mimo_document_index_queue")
      .update({ lease_until: new Date(Date.now() + 90000).toISOString() })
      .eq("organization_id", job.organization_id).eq("document_id", job.document_id)
      .eq("revision", job.revision).eq("pending", true).lte("lease_until", now).select("revision").maybeSingle();
    if (claim.error) throw claim.error;
    if (!claim.data) continue;
    try {
      const { data: doc, error: sourceError } = await db.from("converted_documents")
        .select("id,markdown,status,deleted_at").eq("id", job.document_id).eq("organization_id", job.organization_id).maybeSingle();
      if (sourceError) throw sourceError;
      const available = job.operation === "upsert" && doc?.status === "ready" && !doc.deleted_at && Boolean(doc.markdown?.trim());
      let nextOffset = 0, pending = false;
      if (!available) {
        await pineconeRequest(job.organization_id, "delete", { filter: { document_id: { $eq: job.document_id } } });
      } else {
        const markdown = doc!.markdown as string, version = fingerprint(markdown);
        if (!job.chunk_offset) {
          await pineconeRequest(job.organization_id, "delete", {
            filter: { $and: [{ document_id: { $eq: job.document_id } }, { version: { $ne: version } }] },
          });
        }
        const documents: Record<string, unknown>[] = [];
        let offset = job.chunk_offset as number;
        // At most 20 chunks per job; progress is durable for documents up to Library's 2 MB limit.
        while (offset < markdown.length && documents.length < 20) {
          const chunk = markdown.slice(offset, offset + 2400);
          if (chunk.trim()) documents.push({ _id: doc!.id + ":" + version + ":" + offset,
            document_id: doc!.id, version, offset, chunk_text: chunk });
          offset += 2200;
        }
        if (documents.length) await pineconeRequest(job.organization_id, "upsert", { documents });
        nextOffset = offset; pending = offset < markdown.length;
      }
      // New revisions supersede this worker. Never acknowledge work queued after our claim.
      const saved = await db.from("mimo_document_index_queue").update({ chunk_offset: nextOffset, pending,
        lease_until: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("organization_id", job.organization_id).eq("document_id", job.document_id).eq("revision", job.revision);
      if (saved.error) throw saved.error;
      processed++;
    } catch {
      const retry = await db.from("mimo_document_index_queue").update({ lease_until: new Date(Date.now() + 300000).toISOString() })
        .eq("organization_id", job.organization_id).eq("document_id", job.document_id).eq("revision", job.revision);
      if (retry.error) throw retry.error;
      console.warn("mimo_document_sync_deferred", { reason: "provider_or_source_unavailable" });
    }
  }
  return { configured: true, processed };
}
