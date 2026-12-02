import { NextResponse } from "next/server";
import { pineconeConfigured } from "@/lib/mimo/pinecone";
import { syncLibraryDocuments } from "@/lib/mimo/sync";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!pineconeConfigured()) return NextResponse.json({ configured: false });
  try { return NextResponse.json(await syncLibraryDocuments()); }
  catch { return NextResponse.json({ error: "Library sync deferred" }, { status: 503 }); }
}
