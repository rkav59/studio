import { NextResponse } from "next/server";
import { z } from "zod";
import { chatIdentity,ownedChat,removeChatFiles,chatHeaders,smallJson } from "@/lib/mimo/chat-server";
import { billingDb } from "@/lib/billing/server";
export const runtime="nodejs";export const maxDuration=60;
const Patch=z.union([
 z.object({action:z.literal("stop")}).strict(),
 z.object({action:z.literal("rename"),title:z.string().trim().min(1).max(160)}).strict(),
 z.object({action:z.literal("pin"),value:z.boolean()}).strict(),
 z.object({action:z.literal("archive"),value:z.boolean()}).strict(),
 z.object({action:z.literal("select"),messageId:z.string().uuid()}).strict(),
 z.object({action:z.literal("feedback"),messageId:z.string().uuid(),value:z.enum(["positive","negative"]).nullable()}).strict(),
]);
type Context={params:Promise<{id:string}>};
export async function GET(request:Request,{params}:Context){
 try{const {id}=await params;z.string().uuid().parse(id);const auth=await chatIdentity(request),chat=await ownedChat(auth,id);
  const files=await auth.client.from("mimo_chat_files").select("id,chat_id,filename,kind,extension,source_bytes,source_path,library_id,status,warning").eq("chat_id",id);
  if(files.error)throw files.error;return NextResponse.json({chat,files:files.data??[]},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"This chat is unavailable or you do not have access."},{status:404,headers:chatHeaders});}
}
export async function PATCH(request:Request,{params}:Context){
 try{const {id}=await params;z.string().uuid().parse(id);const auth=await chatIdentity(request);await ownedChat(auth,id);
  const input=Patch.parse(await smallJson(request,2048)),db=billingDb();
  if(input.action==="stop"){
 const stopped=await db.rpc("stop_mimo_chat_turn",{member:auth.user.id,tenant:auth.profile.organization_id,target:id});if(stopped.error||!stopped.data)throw Error("stop");
 }else if(input.action==="select"||input.action==="feedback"){
   const changed=await db.rpc("change_mimo_chat_message",{member:auth.user.id,tenant:auth.profile.organization_id,target:id,message:input.messageId,command:input.action,choice:input.action==="feedback"?input.value:null});
   if(changed.error)throw changed.error;
  }else{
   const values=input.action==="rename"?{title:input.title}:input.action==="pin"?{pinned:input.value}:{archived:input.value};
   const result=await db.from("mimo_chats").update({...values,updated_at:new Date().toISOString()}).eq("id",id).eq("owner_id",auth.user.id).eq("organization_id",auth.profile.organization_id);
   if(result.error)throw result.error;
  }
  return NextResponse.json({ok:true},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"This chat changed or is unavailable. Refresh and try again."},{status:409,headers:chatHeaders});}
}
export async function DELETE(request:Request,{params}:Context){
 try{const {id}=await params;z.string().uuid().parse(id);const auth=await chatIdentity(request),chat=await ownedChat(auth,id);
  if(chat.generating&&Date.parse(chat.run_until)>Date.now())return NextResponse.json({error:"Stop the response before deleting this chat."},{status:409,headers:chatHeaders});
  await removeChatFiles(id,auth.profile.organization_id,auth.user.id);
  const removed=await billingDb().from("mimo_chats").delete().eq("id",id).eq("owner_id",auth.user.id).eq("organization_id",auth.profile.organization_id);
  if(removed.error)throw removed.error;return NextResponse.json({ok:true},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"The chat could not be deleted. Retry shortly."},{status:503,headers:chatHeaders});}
}
