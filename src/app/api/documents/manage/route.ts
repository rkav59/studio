import { NextResponse, after } from "next/server";
import { syncLibraryDocuments } from "@/lib/mimo/sync";
import { z } from "zod";
import { verifiedClient } from "@/lib/supabase/server";
import { billingDb } from "@/lib/billing/server";
import { canDeleteLibraryItems } from "@/lib/documents/categories";
import { reportServerError } from "@/lib/monitoring/report-server-error";
export const runtime="nodejs";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store"};
const Input=z.object({documentId:z.string().uuid(),decision:z.enum(["delete","reject"]),requestId:z.string().uuid().optional(),note:z.string().max(2000).default("")}).strict();
export async function POST(request:Request){
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return NextResponse.json({error:"Sign in to continue."},{status:401,headers});
 try{
  const {client,user}=await verifiedClient(token);
  const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));
  if(claims.client_id)return NextResponse.json({error:"Sign in directly to SHEiQpro to manage Library documents."},{status:403,headers});
  const {data:profile,error:profileError}=await client.from("profiles").select("active,role,organization_id").eq("id",user.id).single();
  if(profileError||!profile?.active||!canDeleteLibraryItems(profile.role))return NextResponse.json({error:"Only admins and SHE officers can delete documents or review deletion requests."},{status:403,headers});
  const text=await request.text();if(text.length>5000)return NextResponse.json({error:"The request is too large."},{status:400,headers});
  const parsed=Input.safeParse(JSON.parse(text));if(!parsed.success)return NextResponse.json({error:"Choose a valid Library action."},{status:400,headers});
  const input=parsed.data,admin=billingDb();
  const {data:document,error}=await admin.from("converted_documents").select("id,source_path,deleted_at").eq("id",input.documentId).eq("organization_id",profile.organization_id).single();
  if(error||!document)return NextResponse.json({error:"Document unavailable."},{status:404,headers});
  if(!(input.decision==="delete"&&document.deleted_at)){
   const result=await client.rpc("manage_library_document",{target:input.documentId,decision:input.decision,review_request:input.requestId??null,decision_note:input.note});
   if(result.error)return NextResponse.json({error:"This item or request changed. Refresh the Library and try again."},{status:409,headers});
  }
  if(input.decision==="delete"){
   const removal=await admin.storage.from("ai-source-documents").remove([document.source_path]);
   if(removal.error){await reportServerError(removal.error,"library_deletion","source_cleanup");return NextResponse.json({error:"The document is no longer visible, but file removal did not finish. Retry this deletion to complete it."},{status:503,headers});}
  }
  if(input.decision==="delete")after(async()=>{await syncLibraryDocuments(profile.organization_id,input.documentId).catch(()=>{});});
  return NextResponse.json({ok:true},{headers});
 }catch(cause){await reportServerError(cause,"library_deletion","unexpected_failure");return NextResponse.json({error:"The Library action could not be completed. Check your session and try again."},{status:503,headers});}
}
