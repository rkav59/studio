import "server-only";
import { billingDb } from "@/lib/billing/server";
import { fingerprint,pineconeConfigured,pineconeRequest } from "./pinecone";
import { loadOperationalRecord,type RecordJob } from "./operational-records";
export async function syncOperationalRecords(org?:string) {
 if(!pineconeConfigured())return {configured:false,processed:0};
 const db=billingDb(),now=new Date().toISOString(),started=Date.now();
 let query=db.from("mimo_record_index_queue").select("*").eq("pending",true).lte("lease_until",now).order("updated_at").limit(20);
 if(org)query=query.eq("organization_id",org);
 const jobs=await query;if(jobs.error)throw jobs.error;
 let processed=0;
 for(const job of (jobs.data??[]) as RecordJob[]){
  if(Date.now()-started>20000)break;
  const claim=await db.from("mimo_record_index_queue").update({lease_until:new Date(Date.now()+90000).toISOString()})
   .eq("source_key",job.source_key).eq("revision",job.revision).eq("pending",true).lte("lease_until",now).select("revision").maybeSingle();
  if(claim.error)throw claim.error;if(!claim.data)continue;
  try{
   const source=await loadOperationalRecord(db,job);
   let offset=0,pending=false;
   if(!source){
    await pineconeRequest(job.organization_id,"delete",{filter:{record_key:{$eq:job.source_key}}},"records");
   }else{
    const version=fingerprint(source.text);
    if(!job.chunk_offset)await pineconeRequest(job.organization_id,"delete",{filter:{$and:[{record_key:{$eq:job.source_key}},{version:{$ne:version}}]}},"records");
    offset=job.chunk_offset;const documents:Record<string,unknown>[]=[];
    while(offset<source.text.length&&documents.length<20){
     documents.push({_id:job.source_key+":"+version+":"+offset,record_key:job.source_key,version,offset,
      collection:job.collection,access_scope:source.accessScope,owner_id:source.owner,chunk_text:source.text.slice(offset,offset+2400)});
     offset+=2200;
    }
    if(documents.length)await pineconeRequest(job.organization_id,"upsert",{documents},"records");
    pending=offset<source.text.length;
   }
   const saved=await db.from("mimo_record_index_queue").update({chunk_offset:offset,pending,lease_until:new Date().toISOString(),updated_at:new Date().toISOString()})
    .eq("source_key",job.source_key).eq("revision",job.revision);
   if(saved.error)throw saved.error;processed++;
  }catch{
   const retry=await db.from("mimo_record_index_queue").update({lease_until:new Date(Date.now()+300000).toISOString()})
    .eq("source_key",job.source_key).eq("revision",job.revision);
   if(retry.error)throw retry.error;
   console.warn("mimo_record_sync_deferred",{reason:"provider_or_source_unavailable"});
  }
 }
 return {configured:true,processed};
}
