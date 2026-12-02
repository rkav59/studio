'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScanText, Upload, Download, Copy } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { PageHeading } from '@/components/ui/page-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DOCUMENT_ACCEPT, listDocuments, loadSavedDocument, uploadAndConvert, convertSavedDocument, downloadMarkdown, type SavedDocument } from '@/lib/documents/library';
function DocumentWorkspace(){
  const {user,userProfile}=useAuth();const cache=useQueryClient();const params=useSearchParams(),router=useRouter();
  const input=useRef<HTMLInputElement>(null),inFlight=useRef(false),active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const [file,setFile]=useState<File|null>(null),[result,setResult]=useState<SavedDocument|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false),[search,setSearch]=useState(''),[page,setPage]=useState(0);
  const selected=params.get('document');
  const documents=useQuery({queryKey:['saved-documents',user?.uid,userProfile?.organizationId,search,page,'all'],queryFn:()=>listDocuments(search,page),enabled:!!user&&!!userProfile,retry:false,refetchInterval:query=>query.state.data?.rows.some(doc=>doc.status==='processing')?5000:false});
  const opened=useQuery({queryKey:['saved-document',user?.uid,userProfile?.organizationId,selected],queryFn:()=>loadSavedDocument(selected!),enabled:!!selected&&!!user&&!!userProfile,retry:false});
  useEffect(()=>{setResult(opened.data??null);setCopied(false);},[opened.data,selected]);
  useEffect(()=>{setResult(null);setFile(null);setError('');},[user?.uid,userProfile?.organizationId]);
  async function convert(id?:string){
    if(inFlight.current)return;if(!id&&!file){setError('Choose a document first.');return;}
    inFlight.current=true;setBusy(true);setError('');setCopied(false);
    try{const doc=id?await convertSavedDocument(id):await uploadAndConvert(file!);if(!active.current)return;setResult(doc);cache.setQueryData(['saved-document',user?.uid,userProfile?.organizationId,doc.id],doc);router.replace('/document-ai?document='+encodeURIComponent(doc.id));}
    catch(cause){if(active.current)setError(cause instanceof Error?cause.message:'The document could not be converted.');}
    finally{inFlight.current=false;if(active.current)setBusy(false);void cache.invalidateQueries({queryKey:['saved-documents']});void cache.invalidateQueries({queryKey:['saved-document']});}
  }
  async function copy(){try{if(result?.markdown){await navigator.clipboard.writeText(result.markdown);setCopied(true);}}catch{setError('Clipboard access is unavailable. Download the Markdown file instead.');}}
  return <main className="mx-auto w-full max-w-5xl space-y-6">
    <PageHeading>Document AI</PageHeading>
    <Card><CardHeader><CardTitle>Convert and save a document</CardTitle><CardDescription>Save reusable Markdown online. Spreadsheets preserve worksheet names, source row numbers and table data. PDFs and images use AI transcription and your AI allowance.</CardDescription></CardHeader>
      <CardContent><form className="space-y-4" onSubmit={e=>{e.preventDefault();void convert();}}>
        <label htmlFor="document-upload" className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-lg bg-muted/30 p-5 text-center shadow-sm focus-within:ring-2 focus-within:ring-primary"><Upload className="mb-2 h-6 w-6 text-primary" aria-hidden="true"/><span className="max-w-full font-medium [overflow-wrap:anywhere]">{file?.name??'Choose a document'}</span><span className="mt-1 text-sm text-muted-foreground">Excel (.xlsx), PDF, Word (.docx), PowerPoint (.pptx), CSV, text, HTML, Markdown, PNG or JPEG; up to 10 MB. Save older .xls workbooks as .xlsx first.</span><input ref={input} id="document-upload" type="file" className="sr-only" accept={DOCUMENT_ACCEPT} disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setError('');}} /></label>
        <p className="text-sm text-muted-foreground">The original and converted document are saved privately to your account. Other AI fields can read it using “Use saved document”.</p>
        {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={!file||busy||!user||!userProfile} loading={busy}><ScanText className="mr-2 h-4 w-4"/>Convert and save Markdown</Button>
        {busy&&<p role="status">Converting and saving online. The saved item will remain available if you leave this page.</p>}
      </form></CardContent>
    </Card>
    {selected&&opened.isPending&&<p role="status">Loading saved document…</p>}
    {opened.isError&&<p role="alert">{opened.error.message}</p>}
    {result?.status==='ready'&&result.markdown&&<Card><CardHeader><CardTitle>{result.filename}</CardTitle><CardDescription>Saved online · available to other AI fields in your account.</CardDescription>{result.warning&&<p className="text-sm text-amber-700 dark:text-amber-300">{result.warning}</p>}<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" done={copied} onClick={()=>void copy()}><Copy className="mr-2 h-4 w-4"/>Copy Markdown</Button><Button type="button" variant="outline" onClick={()=>downloadMarkdown(result)}><Download className="mr-2 h-4 w-4"/>Download Markdown</Button></div></CardHeader><CardContent><pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted/30 p-4 text-sm leading-6" aria-label="Saved Markdown content">{result.markdown}</pre></CardContent></Card>}
    <Card><CardHeader><CardTitle>My saved documents</CardTitle></CardHeader><CardContent className="space-y-4">
      <Input placeholder="Search saved documents" type="search" aria-label="Search saved documents" maxLength={160} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
      {documents.isPending?<p role="status">Loading documents…</p>:documents.isError?<div role="alert">Saved documents could not be loaded. <Button type="button" variant="outline" onClick={()=>void documents.refetch()}>Retry</Button></div>:<>
        {documents.data.rows.length?<ul className="space-y-3">{documents.data.rows.map(doc=><li key={doc.id} className="app-card flex min-w-0 flex-col gap-3 rounded-lg bg-card p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-medium [overflow-wrap:anywhere]">{doc.filename}</p><p className="text-sm text-muted-foreground">{doc.status==='ready'?'Ready':doc.status==='processing'?'Converting':doc.status==='failed'?'Conversion needs attention':'Original saved'} · {new Date(doc.created_at).toLocaleString()}</p>{doc.error&&<p className="text-sm text-destructive">{doc.error}</p>}</div>{doc.status==='ready'?<Button asChild variant="outline"><Link href={'/document-ai?document='+encodeURIComponent(doc.id)}>Open document</Link></Button>:<Button type="button" variant="outline" disabled={busy||(doc.status==='processing'&&Date.parse(doc.updated_at)>Date.now()-120000)} onClick={()=>void convert(doc.id)}>{doc.status==='pending'?'Convert':'Retry conversion'}</Button>}</li>)}</ul>:<p className="text-muted-foreground">No saved documents found.</p>}
        <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button><span className="text-sm">Page {page+1}</span><Button type="button" variant="outline" disabled={(page+1)*20>=documents.data.count} onClick={()=>setPage(page+1)}>Next</Button></div>
      </>}
    </CardContent></Card>
  </main>;
}
export default function DocumentAiPage(){const {user,userProfile}=useAuth();return <Suspense fallback={<p role="status">Loading Document AI…</p>}><DocumentWorkspace key={(user?.uid??"guest")+":"+(userProfile?.organizationId??"")}/></Suspense>;}
