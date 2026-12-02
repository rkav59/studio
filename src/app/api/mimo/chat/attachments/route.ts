import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authorizeOpenAiRequest } from "@/ai/openai-access";
import { chatIdentity,ownedChat,chatHeaders,smallJson } from "@/lib/mimo/chat-server";
import { billingDb } from "@/lib/billing/server";
export const runtime="nodejs";
const Input=z.union([
 z.object({chatId:z.string().uuid(),filename:z.string().min(1).max(255),bytes:z.number().int().min(1).max(10485760)}).strict(),
 z.object({chatId:z.string().uuid(),libraryId:z.string().uuid()}).strict(),
]);
export async function POST(request:Request){
 try{
  const auth=await chatIdentity(request);await authorizeOpenAiRequest(auth.token,false);
  const input=Input.parse(await smallJson(request,2048));await ownedChat(auth,input.chatId);
  const id=randomUUID(),base={id,chat_id:input.chatId,owner_id:auth.user.id,organization_id:auth.profile.organization_id};
  let values;
  if("libraryId" in input){
   const doc=await auth.client.from("converted_documents").select("filename,status,markdown").eq("id",input.libraryId).eq("status","ready").is("deleted_at",null).single();
   if(doc.error||!doc.data?.markdown)throw Error();
   values={...base,kind:"library",library_id:input.libraryId,filename:doc.data.filename,status:"ready"};
  }else{
   const extension=input.filename.split(".").pop()?.toLowerCase();
   if(!extension||!["pdf","docx","pptx","xlsx","csv","txt","md","html","htm","png","jpg","jpeg"].includes(extension))return NextResponse.json({error:"Choose PDF, Word, PowerPoint, Excel, CSV, text, Markdown, HTML, PNG or JPEG."},{status:400,headers:chatHeaders});
   values={...base,kind:"upload",filename:input.filename,extension,source_bytes:input.bytes,source_path:auth.profile.organization_id+"/"+auth.user.id+"/"+input.chatId+"/"+id+"."+extension,status:"pending"};
  }
  const saved=await billingDb().from("mimo_chat_files").insert(values).select("id,chat_id,filename,kind,extension,source_bytes,source_path,library_id,status,warning").single();
  if(saved.error)throw saved.error;return NextResponse.json({file:saved.data},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"The attachment could not be added. Check your session and AI access."},{status:403,headers:chatHeaders});}
}
