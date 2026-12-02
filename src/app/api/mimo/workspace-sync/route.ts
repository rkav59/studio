import { NextResponse,after } from "next/server";
import { verifiedClient } from "@/lib/supabase/server";
import { pineconeConfigured } from "@/lib/mimo/pinecone";
import { syncWorkspaceKnowledge } from "@/lib/mimo/workspace-sync";
export const runtime="nodejs";export const maxDuration=60;
export async function POST(request:Request){
 try{
  const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)throw Error();
  const {client,user}=await verifiedClient(token);
  if(JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString()).client_id)throw Error();
  const profile=await client.from("profiles").select("organization_id,active").eq("id",user.id).single();
  if(profile.error||!profile.data?.active)throw Error();
  if(pineconeConfigured())after(async()=>{await syncWorkspaceKnowledge(profile.data.organization_id).catch(()=>{});});
  return NextResponse.json({scheduled:true},{status:202,headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"Sign in to sync workspace records."},{status:401});}
}
