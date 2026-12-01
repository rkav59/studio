import { getSupabase } from '@/lib/supabase/client';
export const DOCUMENT_ACCEPT = '.pdf,.docx,.pptx,.xlsx,.csv,.txt,.html,.htm,.md,.png,.jpg,.jpeg';
export const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export type SavedDocument = { id: string; filename: string; status: string; markdown: string | null; warning: string | null; error: string | null; ocr_used: boolean; ocr_pages: number; created_at: string; updated_at: string; source_path: string };
export type DocumentSummary = Pick<SavedDocument, 'id' | 'filename' | 'status' | 'created_at' | 'updated_at' | 'error'>;
export async function listDocuments(search = '', page = 0, readyOnly = false) {
  let query = getSupabase().from('converted_documents').select('id,filename,status,created_at,updated_at,error', {count:'exact'}).order('created_at',{ascending:false}).order('id').range(page*20,page*20+19);
  if (readyOnly) query=query.eq('status','ready');
  if (search.trim()) query=query.ilike('filename','%'+search.trim().replace(/[\\%_]/g,'\\$&')+'%');
  const {data,error,count}=await query; if(error) throw Error('Saved documents could not be loaded. Retry shortly.');
  return {rows:data as DocumentSummary[],count:count??0};
}
export async function loadSavedDocument(id: string) {
  const {data,error}=await getSupabase().from('converted_documents').select('*').eq('id',id).single();
  if(error || !data) throw Error('This document is unavailable or you do not have access.');
  return data as SavedDocument;
}
export async function convertSavedDocument(id: string) {
  const client=getSupabase();
  let {data:{session},error}=await client.auth.getSession();
  if(error || !session) throw Error('Your session is unavailable. Sign in again.');
  const send=(token:string)=>fetch('/api/documents/convert',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({documentId:id})});
  let response=await send(session.access_token);
  if(response.status===401) {
    const refreshed=await client.auth.refreshSession();
    if(refreshed.error || !refreshed.data.session) throw Error('Your session has expired. Sign in again.');
    response=await send(refreshed.data.session.access_token);
  }
  const payload=await response.json(); if(!response.ok) throw Error(payload.error || 'Conversion could not be completed.');
  return payload as SavedDocument;
}
export async function uploadAndConvert(file:File) {
  if(!file.size || file.size>MAX_SOURCE_BYTES) throw Error('Choose a non-empty document up to 10 MB.');
  const extension=file.name.split('.').pop()?.toLowerCase() || '';
  if(!DOCUMENT_ACCEPT.split(',').includes('.'+extension)) throw Error('Choose a supported document. Save older Office files as DOCX, PPTX or XLSX first.');
  const client=getSupabase();
  const {data,error}=await client.from('converted_documents').insert({filename:file.name.slice(0,255),extension,source_bytes:file.size}).select('id,source_path').single();
  if(error || !data) throw Error('The document could not be saved. Check your connection and account access.');
  const upload=await client.storage.from('ai-source-documents').upload(data.source_path,file,{contentType:file.type || 'application/octet-stream',upsert:false});
  if(upload.error) { await client.from('converted_documents').delete().eq('id',data.id); throw Error('The original document could not be uploaded. Retry.'); }
  return convertSavedDocument(data.id);
}
export function downloadMarkdown(document:SavedDocument) {
  if(!document.markdown) return;
  const url=URL.createObjectURL(new Blob([document.markdown],{type:'text/markdown;charset=utf-8'}));
  const link=window.document.createElement('a'); link.href=url;link.download=document.filename.replace(/\.[^.]+$/,'')+'.md';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
