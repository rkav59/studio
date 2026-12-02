"use client";
import { getSupabase } from "@/lib/supabase/client";
import { downloadOriginal,loadSavedDocument } from "@/lib/documents/library";
import type { ChatFile } from "./chat-types";
export async function chatApi(path:string,method="GET",body?:unknown){
 const {data}=await getSupabase().auth.getSession();if(!data.session)throw Error("Sign in again to use Mimo.");
 const response=await fetch("/api/mimo/chat/"+path,{method,headers:{Authorization:"Bearer "+data.session.access_token,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store"});
 const result=await response.json();if(!response.ok)throw Error(result.error||"Mimo could not complete this request.");return result;
}
export async function uploadChatFile(chatId:string,file:File,onPhase:(phase:string)=>void){
 if(!file.size||file.size>10485760)throw Error("Choose a non-empty file up to 10 MB.");
 onPhase("Uploading");const registered=await chatApi("attachments","POST",{chatId,filename:file.name,bytes:file.size});
 const uploaded=await getSupabase().storage.from("mimo-chat-files").upload(registered.file.source_path,file,{upsert:false,contentType:file.type||"application/octet-stream"});
 if(uploaded.error)throw Error("The file could not be uploaded. Try again.");
 onPhase("Reading");const prepared=await chatApi("attachments/"+registered.file.id,"POST",{});return prepared.file as ChatFile;
}
export async function downloadChatFile(file:ChatFile){
 if(file.kind==="library"&&file.library_id){await downloadOriginal(await loadSavedDocument(file.library_id));return;}
 if(!file.source_path)throw Error("This attachment is unavailable.");
 const result=await getSupabase().storage.from("mimo-chat-files").createSignedUrl(file.source_path,60);
 if(result.error||!result.data)throw Error("This attachment is unavailable.");
 const link=document.createElement("a");link.href=result.data.signedUrl;link.target="_blank";link.rel="noopener noreferrer";link.download=file.filename;link.click();
}
export async function streamChat(body:unknown,signal:AbortSignal,onEvent:(event:Record<string,unknown>)=>void){
 const {data}=await getSupabase().auth.getSession();if(!data.session)throw Error("Sign in again to use Mimo.");
 const response=await fetch("/api/mimo/chat/respond",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(175000)]),cache:"no-store"});
 if(!response.ok){const result=await response.json();throw Error(result.error||"Mimo could not respond.");}
 if(!response.body)throw Error("The connection ended. Retry your message.");
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer="",done=false;
 try{
  while(true){const chunk=await reader.read();if(chunk.done)break;buffer+=decoder.decode(chunk.value,{stream:true});buffer=buffer.replace(/\r\n/g,"\n");
   if(buffer.length>1000000)throw Error("The response was too large.");
   let cut:number;while((cut=buffer.indexOf("\n\n"))>=0){
    const frame=buffer.slice(0,cut);buffer=buffer.slice(cut+2);
    const raw=frame.split("\n").filter(line=>line.startsWith("data:")).map(line=>line.slice(5).trim()).join("\n");if(!raw)continue;
    const event=JSON.parse(raw);if(event.type==="done")done=true;if(event.type!=="ping")onEvent(event);
   }
  }
  if(!done&&!signal.aborted)throw Error("The connection was interrupted. Your partial response may be saved; retry if needed.");
 }finally{reader.releaseLock();}
}
