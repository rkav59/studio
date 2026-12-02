import { DOCUMENT_CATEGORIES, type DocumentCategory } from './categories';
import { getSupabase } from '@/lib/supabase/client';
export const DOCUMENT_ACCEPT = '.pdf,.docx,.pptx,.xlsx,.csv,.txt,.html,.htm,.md,.png,.jpg,.jpeg';
export const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export type SavedDocument = { id: string; owner_id: string; category: DocumentCategory; filename: string; status: string; markdown: string | null; warning: string | null; error: string | null; ocr_used: boolean; ocr_pages: number; created_at: string; updated_at: string; source_path: string };
export type DocumentSummary = Pick<SavedDocument, 'id' | 'owner_id' | 'category' | 'filename' | 'status' | 'created_at' | 'updated_at' | 'error'>;
export async function listDocuments(search = '', page = 0, readyOnly = false, category = '') {
  let query = getSupabase().from('converted_documents').select('id,owner_id,category,filename,status,created_at,updated_at,error', {count:'exact'}).order('created_at',{ascending:false}).order('id').range(page*20,page*20+19);
  if (readyOnly) query=query.eq('status','ready');
  if (category) query=query.eq('category',category);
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
export async function uploadAndConvert(file:File, category:DocumentCategory, keepOriginalOnFailure=false) {
  if(!file.size || file.size>MAX_SOURCE_BYTES) throw Error('Choose a non-empty document up to 10 MB.');
  const extension=file.name.split('.').pop()?.toLowerCase() || '';
  if(!DOCUMENT_ACCEPT.split(',').includes('.'+extension)) throw Error('Choose a supported document. Save older Office files as DOCX, PPTX or XLSX first.');
  if(!DOCUMENT_CATEGORIES.includes(category)) throw Error('Choose a document category.');
  const client=getSupabase();
  const {data,error}=await client.from('converted_documents').insert({category,filename:file.name.slice(0,255),extension,source_bytes:file.size}).select('id,source_path').single();
  if(error || !data) throw Error('The document could not be saved. Check your connection and account access.');
  const upload=await client.storage.from('ai-source-documents').upload(data.source_path,file,{contentType:file.type || 'application/octet-stream',upsert:false});
  if(upload.error) { await client.from('converted_documents').update({status:'failed',error:'Upload did not finish.'}).eq('id',data.id); throw Error('The document could not be uploaded. Please retry.'); }
  try { return await convertSavedDocument(data.id); }
  catch(cause) { if(keepOriginalOnFailure) return loadSavedDocument(data.id); throw cause; }
}
export function downloadMarkdown(document:SavedDocument) {
  if(!document.markdown) return;
  const url=URL.createObjectURL(new Blob([document.markdown],{type:'text/markdown;charset=utf-8'}));
  const link=window.document.createElement('a'); link.href=url;link.download=document.filename.replace(/\.[^.]+$/,'')+'.md';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export async function downloadOriginal(document: Pick<SavedDocument,'source_path'|'filename'>) {
  const {data,error}=await getSupabase().storage.from('ai-source-documents').createSignedUrl(document.source_path,60,{download:document.filename});
  if(error||!data) throw Error('The original document could not be downloaded. Please retry.');
  const link=window.document.createElement('a');link.href=data.signedUrl;link.click();
}
export type LibraryDeletionRequest={id:string;document_id:string;document_title:string;reason:string;status:'pending'|'approved'|'rejected';created_at:string;review_note:string;requested_by:string;requester_name:string;reviewed_at:string|null};
export async function listDeletionRequests(page=0,status='pending') {
  let query=getSupabase().from('library_deletion_requests').select('id,document_id,document_title,reason,status,created_at,review_note,requested_by,requester_name,reviewed_at',{count:'exact'}).order('created_at',{ascending:false}).order('id').range(page*20,page*20+19);
  if(status)query=query.eq('status',status);
  const {data,error,count}=await query;if(error)throw Error('Deletion requests could not be loaded.');
  return {rows:data as LibraryDeletionRequest[],count:count??0};
}
export async function requestDocumentDeletion(id:string,reason:string){
  const {error}=await getSupabase().rpc('request_library_deletion',{target:id,request_reason:reason});
  if(error)throw Error('The deletion request could not be submitted. Check your access and try again.');
}
export async function manageLibraryDocument(id:string,decision:'delete'|'reject',requestId?:string,note=''){
  const {data:{session}}=await getSupabase().auth.getSession();
  if(!session)throw Error('Sign in to continue.');
  const response=await fetch('/api/documents/manage',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({documentId:id,decision,requestId,note})});
  const body=await response.json();if(!response.ok)throw Error(body.error||'The Library action could not be completed.');
}
