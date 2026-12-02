import { NextResponse } from "next/server";
import { verifiedClient } from "@/lib/supabase/server";
import { billingDb } from "@/lib/billing/server";
import { loadOperationalRecord } from "@/lib/mimo/operational-records";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request,{params}:{params:Promise<{key:string}>}){
 try{
  const {key}=await params;if(!/^[a-f0-9]{32}$/.test(key))throw Error();
  const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)throw Error();
  const {client,user}=await verifiedClient(token);
  if(JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString()).client_id)throw Error();
  const profile=await client.from("profiles").select("organization_id,role,active").eq("id",user.id).single();
  if(profile.error||!profile.data?.active)throw Error();
  const job=await billingDb().from("mimo_record_index_queue").select("*").eq("source_key",key).eq("organization_id",profile.data.organization_id).maybeSingle();
  if(job.error||!job.data)throw Error();
  const source=await loadOperationalRecord(client,job.data,profile.data.role);if(!source)throw Error();
  return NextResponse.json({id:job.data.record_id,category:source.category,title:source.title,label:source.label,data:source.data},{headers});
 }catch{return NextResponse.json({error:"This record is unavailable or you do not have access."},{status:404,headers});}
}
