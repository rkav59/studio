import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeOpenAiRequest } from "@/ai/openai-access";
import { chatIdentity,chatHeaders,smallJson } from "@/lib/mimo/chat-server";
import { convertDocument } from "@/lib/documents/convert-server";
import { billingDb } from "@/lib/billing/server";
export const runtime="nodejs";export const maxDuration=120;
type Context={params:Promise<{id:string}>};
export async function POST(request:Request,{params}:Context){
 try{
  const {id}=await params;z.string().uuid().parse(id);const auth=await chatIdentity(request);await authorizeOpenAiRequest(auth.token,false);
  const file=await auth.client.from("mimo_chat_files").select("*").eq("id",id).single();
  if(file.error||!file.data)throw Error();
  if(file.data.kind!=="upload"||file.data.status==="ready")return NextResponse.json({file:file.data},{headers:chatHeaders});
  const db=billingDb(),claim=await db.from("mimo_chat_files").update({status:"processing"}).eq("id",id).in("status",["pending","failed"]).select("id").maybeSingle();
  if(claim.error||!claim.data)return NextResponse.json({error:"This file is already being prepared."},{status:409,headers:chatHeaders});
  try{
   const source=await auth.client.storage.from("mimo-chat-files").download(file.data.source_path);
   if(source.error||!source.data||source.data.size!==file.data.source_bytes||source.data.size>10485760)throw Error();
   const bytes=Buffer.from(await source.data.arrayBuffer()),extension=file.data.extension;
   let markdown:string|null=null,warning:string|null=null;
   if(extension==="pdf"){if(!bytes.subarray(0,8).toString().startsWith("%PDF-"))throw Error();warning="Mimo reads this PDF directly when you send your message.";}
   else if(["png","jpg","jpeg"].includes(extension)){
    if(!(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.subarray(0,3).equals(Buffer.from([255,216,255]))))throw Error();
    warning="Mimo reads this image directly when you send your message.";
   }else{const result=await convertDocument(bytes,file.data.filename,extension,auth.token);markdown=result.markdown;warning=result.warning;}
   const saved=await db.from("mimo_chat_files").update({status:"ready",markdown,warning}).eq("id",id).eq("owner_id",auth.user.id).select("*").single();
   if(saved.error)throw saved.error;return NextResponse.json({file:saved.data},{headers:chatHeaders});
  }catch{await db.from("mimo_chat_files").update({status:"failed",warning:"This file could not be read. Check it and upload it again."}).eq("id",id);throw Error();}
 }catch{return NextResponse.json({error:"The file could not be read. Check that it is readable, then try uploading it again."},{status:422,headers:chatHeaders});}
}
export async function GET(request:Request,{params}:Context){
 try{const {id}=await params;z.string().uuid().parse(id);const auth=await chatIdentity(request);
  const file=await auth.client.from("mimo_chat_files").select("*").eq("id",id).single();if(file.error||!file.data)throw Error();
  return NextResponse.json({file:file.data},{headers:chatHeaders});
 }catch{return NextResponse.json({error:"This attachment is unavailable."},{status:404,headers:chatHeaders});}
}
