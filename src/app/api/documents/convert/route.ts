import { reportServerError } from '@/lib/monitoring/report-server-error';
import { NextResponse, after } from 'next/server';
import { syncLibraryDocuments } from '@/lib/mimo/sync';
import { verifiedClient } from '@/lib/supabase/server';
import { convertDocument, DocumentConversionError } from '@/lib/documents/convert-server';
import { billingDb } from '@/lib/billing/server';
import { AiDraftError } from '@/ai/draft-error';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){
  const token=request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return NextResponse.json({error:'Sign in to process a document.'},{status:401,headers});
  let auth;try{auth=await verifiedClient(token);}catch{return NextResponse.json({error:'Your session has expired. Sign in again.'},{status:401,headers});}
  let id:string;try{const body=await request.text();if(body.length>1024)throw Error();const input=JSON.parse(body);if(typeof input.documentId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.documentId))throw Error();id=input.documentId;}catch{return NextResponse.json({error:'Choose a saved source document to convert.'},{status:400,headers});}
  const {client}=auth;
  const profile=await client.from('profiles').select('active,role').eq('id',auth.user.id).single();
  if(profile.error||!profile.data?.active)return NextResponse.json({error:'An active account with document access is required.'},{status:403,headers});
  const {data:document,error}=await client.from('converted_documents').select('*').eq('id',id).single();
  if(error||!document)return NextResponse.json({error:'This document is unavailable or you do not have access.'},{status:404,headers});
  if(document.owner_id!==auth.user.id&&!['admin','she_officer'].includes(profile.data.role))return NextResponse.json({error:'Only the uploader, an admin or a SHE officer may prepare this document.'},{status:403,headers});
  const admin=billingDb();
  if(document.status==='ready')return NextResponse.json(document,{headers});
  if(document.status==='processing'&&Date.parse(document.updated_at)>Date.now()-120000)return NextResponse.json({error:'This document is being prepared. Open it again shortly.'},{status:409,headers});
  const {data:claimed,error:claimError}=await admin.from('converted_documents').update({status:'processing',error:null}).eq('id',id).is('deleted_at',null).eq('updated_at',document.updated_at).select('updated_at').maybeSingle();
  if(claimError||!claimed)return NextResponse.json({error:'This document is already being processed. Retry shortly.'},{status:409,headers});
  try{
    const source=await client.storage.from('ai-source-documents').download(document.source_path);
    if(source.error||!source.data){await reportServerError(source.error,'document_conversion','source_download');throw new DocumentConversionError('The original upload is unavailable. Upload the document again.');}
    if(source.data.size!==document.source_bytes||source.data.size>10485760)throw new DocumentConversionError('The uploaded document size is invalid. Upload it again.');
    const result=await convertDocument(Buffer.from(await source.data.arrayBuffer()),document.filename,document.extension,token);
    const {data:saved,error:saveError}=await admin.from('converted_documents').update({...result,status:'ready',error:null}).eq('id',id).is('deleted_at',null).eq('updated_at',claimed.updated_at).select('*').single();
    if(saveError||!saved){await reportServerError(saveError,'document_conversion','markdown_save');throw new DocumentConversionError('Converted text could not be saved online. Retry conversion from your saved documents.');}
    after(async()=>{await syncLibraryDocuments(saved.organization_id,saved.id).catch(()=>{});});
    return NextResponse.json(saved,{headers});
  }catch(cause){
    if(!(cause instanceof DocumentConversionError))await reportServerError(cause,'document_conversion',cause instanceof AiDraftError?'provider_failure':'unexpected_failure');
    const message=cause instanceof DocumentConversionError||cause instanceof AiDraftError?cause.message:'Conversion could not be completed. Check that the file is readable, or retry shortly. For PDFs and images, check AI access in your account.';
    await admin.from('converted_documents').update({status:'failed',error:message}).eq('id',id).is('deleted_at',null).eq('updated_at',claimed.updated_at);
    return NextResponse.json({error:message},{status:422,headers});
  }
}

