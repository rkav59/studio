import { NextResponse } from "next/server";
import { billingDb,billingIdentity } from "@/lib/billing/server";
import { DEVELOPER_ORGANIZATION_ID } from "@/lib/billing/developer-organization";
import { pineconeConfigured } from "@/lib/mimo/pinecone";
import { syncWorkspaceKnowledge } from "@/lib/mimo/workspace-sync";
export const runtime="nodejs";export const maxDuration=120;
const headers={"Cache-Control":"private, no-store"};
async function operator(request:Request){
 const authorization=request.headers.get("authorization"),identity=await billingIdentity(authorization);
 if(!identity||identity.role!=="admin"||identity.organizationId!==DEVELOPER_ORGANIZATION_ID||
  !identity.user.email_confirmed_at||identity.user.email?.toLowerCase()!=="rapportsango@gmail.com")throw Error();
 const token=authorization!.match(/^Bearer (.+)$/i)![1];
 if(JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString()).client_id)throw Error();
}
export async function GET(request:Request){
 try{
  await operator(request);const db=billingDb();
  const [documents,records]=await Promise.all([
   db.from("mimo_document_index_queue").select("document_id",{count:"exact",head:true}).eq("pending",true),
   db.from("mimo_record_index_queue").select("source_key",{count:"exact",head:true}).eq("pending",true),
  ]);
  if(documents.error||records.error)throw Error();
  return NextResponse.json({canSyncAll:true,configured:pineconeConfigured(),pending:(documents.count??0)+(records.count??0)},{headers});
 }catch{return NextResponse.json({error:"Unavailable"},{status:404,headers});}
}
export async function POST(request:Request){
 try{await operator(request);}catch{return NextResponse.json({error:"Unavailable"},{status:404,headers});}
 if(!pineconeConfigured())return NextResponse.json({error:"Pinecone setup is pending."},{status:503,headers});
 // Operator action starts indexing only. It never returns records or changes retrieval permissions.
 try{
  const started=Date.now();let processed=0;
  for(let batch=0;batch<3&&Date.now()-started<65000;batch++){
   const result=await syncWorkspaceKnowledge();processed+=result.processed;if(!result.processed)break;
  }
  return NextResponse.json({processed},{headers});
 }catch{return NextResponse.json({error:"Some indexing work was deferred. Try again shortly."},{status:503,headers});}
}
