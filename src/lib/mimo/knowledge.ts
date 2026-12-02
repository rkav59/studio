import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { billingDb } from "@/lib/billing/server";
import { fingerprint,pineconeConfigured,pineconeRequest,retrieveLibraryContext,type LibrarySource } from "./pinecone";
import { loadOperationalRecord,type RecordJob } from "./operational-records";
async function retrieveRecords(client:SupabaseClient,org:string,user:string,role:string,query:string){
 if(!pineconeConfigured())return {context:"",sources:[] as LibrarySource[],state:"disabled"};
 try{
  const access:Record<string,unknown>[]=[{access_scope:{$eq:"workspace"}},{owner_id:{$eq:user}}];
  if(["admin","she_officer"].includes(role))access.push({collection:{$eq:"incidents"}});
  const response=await pineconeRequest(org,"search",{top_k:16,score_by:[{type:"embed",fields:["chunk_text"],query:query.slice(0,2000)}],
   filter:{$or:access},include_fields:["record_key","version","offset"]},"records");
  const candidates=(Array.isArray(response.matches)?response.matches:[]) as {record_key?:string;version?:string;offset?:number;_score?:number}[];
  const matches=candidates.filter(m=>typeof m.record_key==="string"&&/^[a-f0-9]{32}$/.test(m.record_key)&&
   typeof m.version==="string"&&Number.isInteger(m.offset)&&m.offset!>=0&&typeof m._score==="number"&&m._score>=0.25);
  if(!matches.length)return {context:"",sources:[] as LibrarySource[],state:"empty"};
  const rows=await billingDb().from("mimo_record_index_queue").select("*").eq("organization_id",org).in("source_key",[...new Set(matches.map(m=>m.record_key!))]);
  if(rows.error)throw rows.error;
  const sections:string[]=[],sources:LibrarySource[]=[];
  const loaded=new Map<string,Awaited<ReturnType<typeof loadOperationalRecord>>>();
  for(const match of matches){
   const job=rows.data?.find(r=>r.source_key===match.record_key) as RecordJob|undefined;if(!job)continue;
   if(!loaded.has(job.source_key))loaded.set(job.source_key,await loadOperationalRecord(client,job,role));
   const source=loaded.get(job.source_key);
   if(!source||fingerprint(source.text)!==match.version||match.offset!>=source.text.length)continue;
   const reference="Record "+(sections.length+1);
   sections.push(JSON.stringify({reference,title:source.title,type:source.label,href:source.href,excerpt:source.text.slice(match.offset,match.offset!+2400)}));
   sources.push({id:job.source_key,title:source.title.slice(0,255),href:source.href,reference});if(sources.length>=4)break;
  }
  return {context:sections.join("\n"),sources,state:sources.length?"ready":"empty"};
 }catch{
  console.warn("mimo_record_retrieval_unavailable",{reason:"provider_or_permission_unavailable"});
  return {context:"",sources:[] as LibrarySource[],state:"unavailable"};
 }
}
export async function retrieveWorkspaceContext(client:SupabaseClient,org:string,user:string,role:string,query:string){
 const [library,records]=await Promise.all([retrieveLibraryContext(client,org,query),retrieveRecords(client,org,user,role,query)]);
 const sources=[...library.sources,...records.sources];
 const states=[library.state,records.state],failed=states.includes("unavailable");
 const state=states.every(s=>s==="disabled")?"disabled":failed?(sources.length?"partial":"unavailable"):sources.length?"ready":"empty";
 return {context:sources.length ? JSON.stringify({coverage:"Selected permitted excerpts only, not a complete dataset. Do not infer exact totals, trends or absence from search hits."})+"\n"+[library.context,records.context].filter(Boolean).join("\n") : "",sources,state};
}
