import { NextResponse } from "next/server";
import { pineconeConfigured } from "@/lib/mimo/pinecone";
import { syncWorkspaceKnowledge } from "@/lib/mimo/workspace-sync";
import { cleanupTemporaryChats } from "@/lib/mimo/chat-server";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await cleanupTemporaryChats().catch(()=>console.warn("mimo_temporary_cleanup_deferred"));
  if (!pineconeConfigured()) return NextResponse.json({ configured: false });
  try {
    const started=Date.now();let processed=0;
    for(let batch=0;batch<3&&Date.now()-started<65000;batch++){
      const result=await syncWorkspaceKnowledge();processed+=result.processed;if(!result.processed)break;
    }
    return NextResponse.json({configured:true,processed});
  }
  catch { return NextResponse.json({ error: "Workspace sync deferred" }, { status: 503 }); }
}
