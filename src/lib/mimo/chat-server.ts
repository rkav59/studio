import "server-only";
import { verifiedClient } from "@/lib/supabase/server";
import { billingDb } from "@/lib/billing/server";
export async function chatIdentity(request:Request){
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)throw Error("unauthorized");
 const {client,user}=await verifiedClient(token);
 if(user.is_anonymous||!user.email_confirmed_at||JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString()).client_id)throw Error("unauthorized");
 const profile=await client.from("profiles").select("organization_id,role,active,country").eq("id",user.id).single();
 if(profile.error||!profile.data?.active||!profile.data.organization_id)throw Error("unauthorized");
 return {client,user,profile:profile.data,token};
}
export async function ownedChat(auth:Awaited<ReturnType<typeof chatIdentity>>,id:string){
 const result=await auth.client.from("mimo_chats").select("*").eq("id",id).single();
 if(result.error||!result.data)throw Error("unavailable");return result.data;
}
export async function removeChatFiles(id:string,org:string,owner:string){
 const db=billingDb();const files=await db.from("mimo_chat_files").select("source_path").eq("chat_id",id).eq("organization_id",org).eq("owner_id",owner);
 if(files.error)throw files.error;const paths=files.data.map(f=>f.source_path).filter((p):p is string=>typeof p==="string"&&!!p);
 if(paths.length){const removed=await db.storage.from("mimo-chat-files").remove(paths);if(removed.error)throw removed.error;}
}
export async function cleanupTemporaryChats(){
 const db=billingDb(),cutoff=new Date(Date.now()-24*60*60*1000).toISOString();
 const result=await db.from("mimo_chats").select("id,organization_id,owner_id,generating,run_until").eq("temporary",true).lt("updated_at",cutoff).limit(20);
 if(result.error)throw result.error;
 for(const chat of result.data??[]){
  if(chat.generating&&Date.parse(chat.run_until)>Date.now())continue;
  await removeChatFiles(chat.id,chat.organization_id,chat.owner_id);
  const removed=await db.from("mimo_chats").delete().eq("id",chat.id).eq("temporary",true).lt("updated_at",cutoff);if(removed.error)throw removed.error;
 }
}
export const chatHeaders={"Cache-Control":"private, no-store"};
export async function smallJson(request:Request,max=64000){
 const body=await request.text();if(new TextEncoder().encode(body).length>max)throw Error("size");return JSON.parse(body);
}

export async function cleanupExpiredSubscriptionChats(){
 const db=billingDb(),chats=await db.rpc("expired_mimo_chats");if(chats.error)throw chats.error;
 for(const chat of chats.data??[]){
  await removeChatFiles(chat.id,chat.organization_id,chat.owner_id);
  const deleted=await db.from("mimo_chats").delete().eq("id",chat.id).eq("organization_id",chat.organization_id);if(deleted.error)throw deleted.error;
 }
 const pending=await db.rpc("expired_mimo_chats");if(pending.error||pending.data?.length)throw Error("Private file cleanup will continue at the next retention run.");
}
