import { NextResponse } from "next/server";
import { z } from "zod";
import { chatIdentity,chatHeaders,smallJson } from "@/lib/mimo/chat-server";
import { authorizeOpenAiRequest } from "@/ai/openai-access";
import { billingDb } from "@/lib/billing/server";
export const runtime="nodejs";
export async function GET(request:Request){
 try{const auth=await chatIdentity(request),url=new URL(request.url);
  const response=await auth.client.rpc("search_mimo_chats",{term:(url.searchParams.get("q")??"").slice(0,160),include_archived:url.searchParams.get("archived")==="1",page_offset:Math.min(10000,Math.max(0,Number(url.searchParams.get("offset"))||0))});
  if(response.error)throw response.error;return NextResponse.json({chats:response.data??[]},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"Your chats could not be loaded. Sign in again or retry."},{status:403,headers:chatHeaders});}
}
export async function POST(request:Request){
 try{const auth=await chatIdentity(request);await authorizeOpenAiRequest(auth.token,false);
  const input=z.object({temporary:z.boolean().default(false)}).strict().parse(await smallJson(request,1024));
  const created=await billingDb().from("mimo_chats").insert({owner_id:auth.user.id,organization_id:auth.profile.organization_id,temporary:input.temporary}).select("*").single();
  if(created.error)throw created.error;return NextResponse.json({chat:created.data},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"A chat could not be created. Check your AI access and session."},{status:403,headers:chatHeaders});}
}
