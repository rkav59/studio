import { NextResponse, after } from "next/server";
import { verifiedClient } from "@/lib/supabase/server";
import { billingDb } from "@/lib/billing/server";
import { pineconeConfigured } from "@/lib/mimo/pinecone";
import { syncLibraryDocuments } from "@/lib/mimo/sync";
export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
async function identity(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw Error("unauthorized");
  const { client, user } = await verifiedClient(token);
  if (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).client_id) throw Error("unauthorized");
  const { data, error } = await client.from("profiles").select("organization_id,active,role").eq("id", user.id).single();
  if (error || !data?.active || !["admin", "she_officer"].includes(data.role)) throw Error("unauthorized");
  return data.organization_id as string;
}
export async function GET(request: Request) {
  try {
    const org = await identity(request);
    const { count, error } = await billingDb().from("mimo_document_index_queue")
      .select("document_id", { count: "exact", head: true }).eq("organization_id", org).eq("pending", true);
    if (error) throw error;
    return NextResponse.json({ configured: pineconeConfigured(), pending: count ?? 0 }, { headers });
  } catch { return NextResponse.json({ error: "An active administrator or SHE officer session is required." }, { status: 403, headers }); }
}
export async function POST(request: Request) {
  try {
    const org = await identity(request);
    if (!pineconeConfigured()) return NextResponse.json({ error: "Pinecone setup is pending." }, { status: 503, headers });
    const result = await syncLibraryDocuments(org);
    after(async () => { await syncLibraryDocuments(org).catch(() => {}); });
    return NextResponse.json(result, { headers });
  } catch { return NextResponse.json({ error: "Library sync could not be completed. Check your session and try again." }, { status: 503, headers }); }
}
