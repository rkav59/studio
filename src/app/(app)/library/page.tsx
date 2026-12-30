'use client';
import { MimoWorkflowAssistance } from "@/components/mimo/workflow-assistance";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { RecordName } from "@/components/ui/record-name";
import { RecordAction } from "@/components/ui/record-action";
import { SearchField } from "@/components/ui/search-field";
import { SectionLinks } from "@/components/ui/module-sections";
import { Suspense,useEffect,useRef,useState } from 'react';
import { useSearchParams,useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { useToast } from '@/hooks/use-toast';
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeading } from '@/components/ui/page-heading';
import { Button } from '@/components/ui/button';

import { Textarea } from '@/components/ui/textarea';
import { BackButton } from '@/components/ui/back-button';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter } from '@/components/ui/dialog';
import { DeletionRequests } from '@/components/documents/deletion-requests';
import { DOCUMENT_CATEGORIES,canDeleteLibraryItems,type DocumentCategory } from '@/lib/documents/categories';
import { DOCUMENT_ACCEPT,listDocuments,loadSavedDocument,uploadAndConvert,convertSavedDocument,downloadOriginal,requestDocumentDeletion,manageLibraryDocument,type LibraryDeletionRequest } from '@/lib/documents/library';
type Action={id:string;title:string;decision:'delete'|'reject'|'request';requestId?:string};
function DocumentReadingStatus({ status }: { status: string }) {
  if (status === "ready") return <StatusBadge tone="success">Ready for use</StatusBadge>;
  if (status === "failed") return <StatusBadge tone="warning">Reading unavailable</StatusBadge>;
  return <StatusBadge tone="info">Preparing</StatusBadge>;
}

function LibraryWorkspace(){
 const {user,userProfile}=useAuth(),cache=useQueryClient(),params=useSearchParams(),router=useRouter(),{toast}=useToast();
 const manager=canDeleteLibraryItems(userProfile?.role),scope=[user?.uid,userProfile?.organizationId,userProfile?.role].join(':');
 const active=useRef(true),inFlight=useRef(false),input=useRef<HTMLInputElement>(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const [file,setFile]=useState<File|null>(null),[category,setCategory]=useState(''),[filter,setFilter]=useRegisterValue("library/page:filter", ''),[search,setSearch]=useRegisterValue("library/page:search", ''),[page,setPage]=useRegisterValue("library/page:page", 0);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[action,setAction]=useState<Action|null>(null),[note,setNote]=useState(''),[actionBusy,setActionBusy]=useState(false),[actionError,setActionError]=useState('');
 const selected=params.get('document'),requestsView=params.get('view')==='requests';
 const selectedValid=!!selected&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(selected);
 const documents=useQuery({queryKey:['saved-documents',scope,search,page,'all',filter],queryFn:()=>listDocuments(search,page,false,filter),enabled:!!userProfile&&!requestsView,retry:false,refetchInterval:query=>query.state.data?.rows.some(doc=>doc.status==='processing'||doc.status==='pending')?5000:false});
 const opened=useQuery({queryKey:['saved-document',scope,selected],queryFn:()=>loadSavedDocument(selected!),enabled:!!userProfile&&selectedValid&&!requestsView,retry:false,refetchInterval:query=>['pending','processing'].includes(query.state.data?.status??'')?5000:false});
 const result=opened.data;
 async function refresh(){await Promise.all([cache.invalidateQueries({queryKey:['saved-documents']}),cache.invalidateQueries({queryKey:['saved-document']}),cache.invalidateQueries({queryKey:['library-deletion-requests']})]);}
 function showAction(next:Action){setAction(next);setNote('');setActionError('');}
 async function addDocument(){
  if(inFlight.current||!file||!DOCUMENT_CATEGORIES.includes(category as DocumentCategory))return;
  inFlight.current=true;setBusy(true);setError('');
  try{
   const document=await uploadAndConvert(file,category as DocumentCategory,true);
   if(!active.current)return;
   setFile(null);setCategory('');if(input.current)input.current.value='';
   toast({title:'Document added to Library',description:'Available to users in your organisation.'});
   router.replace('/library?document='+encodeURIComponent(document.id));
  }catch(cause){if(active.current)setError(cause instanceof Error?cause.message:'The document could not be added.');}
  finally{inFlight.current=false;if(active.current){setBusy(false);void refresh();}}
 }
 async function retryReading(){
  if(!result||inFlight.current)return;inFlight.current=true;setBusy(true);setError('');
  try{await convertSavedDocument(result.id);}catch{if(active.current)setError('Automated reading is not available yet. You can still download the original.');}
  finally{inFlight.current=false;if(active.current){setBusy(false);void refresh();}}
 }
 async function handleAction(){
  if(!action||actionBusy)return;setActionBusy(true);setActionError('');
  try{
   if(action.decision==='request')await requestDocumentDeletion(action.id,note.trim());
   else await manageLibraryDocument(action.id,action.decision,action.requestId,note.trim());
   if(!active.current)return;
   toast({title:action.decision==='request'?'Deletion requested':action.decision==='reject'?'Request rejected':'Document deleted'});
   if(action.decision==='delete'&&selected===action.id)router.replace('/library');
   setAction(null);await refresh();
  }catch(cause){if(active.current)setActionError(cause instanceof Error?cause.message:'The action could not be completed.');}
  finally{if(active.current)setActionBusy(false);}
 }
 async function download(){if(!result)return;try{setError('');await downloadOriginal(result);}catch(cause){setError(cause instanceof Error?cause.message:'Download unavailable.');}}
 const needsReason=action?.decision==='request'||action?.decision==='reject';
 return <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6">
  <PageHeading>Library</PageHeading>
  <nav aria-label="Library sections" className="border-y border-border py-2">
        <SectionLinks links={[
          { label: "Documents", href: "/library", current: !requestsView },
          { label: manager ? "Deletion requests" : "My deletion requests", href: "/library?view=requests", current: requestsView },
        ]} />
      </nav>
  {requestsView?<DeletionRequests scope={scope} manager={manager} onReview={(item:LibraryDeletionRequest,decision)=>showAction({id:item.document_id,title:item.document_title,requestId:item.id,decision})}/>:<>
   <details className="min-w-0 rounded-[var(--radius)] border border-border bg-card px-4 sm:px-6">
    <summary className="min-h-11 cursor-pointer rounded-lg py-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">Add a document</summary>
    <form aria-label="Add a document" className="space-y-4 border-t border-border py-4" onSubmit={e=>{e.preventDefault();void addDocument();}}>
    <label className="block space-y-2"><span className="text-sm font-medium">Document category</span><NativeSelect required value={category} disabled={busy} onChange={e=>setCategory(e.target.value)}><option value="" disabled>Choose a category</option>{DOCUMENT_CATEGORIES.map(value=><option key={value} value={value}>{value}</option>)}</NativeSelect></label>
    <label htmlFor="library-upload" className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-xl border border-border bg-muted p-5 text-center focus-within:ring-2 focus-within:ring-ring"><Upload className="mb-2 h-6 w-6 text-primary" aria-hidden="true"/><span className="max-w-full font-medium break-words">{file?.name??'Choose a document'}</span><span className="mt-1 text-sm text-muted-foreground">Excel (.xlsx), PDF, Word, PowerPoint, CSV, text, HTML, Markdown, PNG or JPEG · up to 10 MB</span><input ref={input} id="library-upload" type="file" className="sr-only" accept={DOCUMENT_ACCEPT} disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setError('');}}/></label>
    <Button type="submit" className="w-full sm:w-auto" disabled={!file||!category||busy||!userProfile} loading={busy}>Add to Library</Button>{busy&&<p role="status" className="text-sm">Adding your document and preparing it for use…</p>}
   </form></details>
   {error&&<p role="alert" className="text-sm text-destructive break-words">{error}</p>}
   <div className={selected ? "grid min-w-0 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "min-w-0"}>
   {selected && <section aria-label="Document details" className="min-w-0 space-y-4 border-b border-border pb-4 lg:col-start-2 lg:row-start-1 lg:border-b-0 lg:border-l lg:pb-0 lg:pl-6">
    <BackButton href="/library" label="Back to documents" />
   {selected&&!selectedValid&&<p role="alert">This document reference is invalid.</p>}
   {selectedValid&&opened.isPending&&<p role="status">Loading document…</p>}
   {selectedValid&&opened.isError&&<p role="alert">This document is unavailable or you do not have access.</p>}
   {result&&<div className="space-y-4">
    <div><h2 className="type-title [overflow-wrap:anywhere]">{result.filename}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <DocumentReadingStatus status={result.status} />
        <p className="text-sm text-muted-foreground tabular-nums">{result.category} · Added <time dateTime={result.created_at}>{new Date(result.created_at).toLocaleString()}</time></p>
      </div></div>
    <div className="flex flex-wrap gap-2"><RecordAction action="download" label={`Download original: ${result.filename}`} onClick={()=>void download()} />{manager?<RecordAction action="delete" label={`Delete document ${result.filename}`} onClick={()=>showAction({id:result.id,title:result.filename,decision:'delete'})} />:<Button type="button" variant="outline" onClick={()=>showAction({id:result.id,title:result.filename,decision:'request'})}>Request deletion</Button>}</div>
    {result.status==="ready" && <MimoWorkflowAssistance workflow="library" label="Summarise this document" document={result}
      context={()=>"Document selected: " + result.filename + ". Use the attached document as the primary source."} />}
    <p className="text-sm text-muted-foreground">{result.status==='ready'?'Available to read in supported forms using “Use Library document”.':result.status==='failed'?'Original saved. Automated reading is currently unavailable.':'Original saved. Preparing for use in forms…'}</p>
    {result.status==='failed'&&(manager||result.owner_id===user?.uid)&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void retryReading()}>Retry reading</Button>}
   </div>}
   </section>}
   <section aria-labelledby="library-documents" className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
    <h2 id="library-documents" className="type-title">Organisation documents</h2>
    <div role="group" aria-label="Document filters" className="grid gap-3 border-y border-border py-3 sm:grid-cols-2"><SearchField aria-label="Search Library documents" placeholder="Search documents by filename" maxLength={160} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} /><label className="block"><span className="sr-only">Filter by category</span><NativeSelect aria-label="Filter documents by category" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="">All categories</option>{DOCUMENT_CATEGORIES.map(value=><option key={value} value={value}>{value}</option>)}</NativeSelect></label></div>
    {documents.isPending?<p role="status">Loading documents…</p>:documents.isError?<p role="alert">Library documents could not be loaded. <Button type="button" variant="outline" onClick={()=>void documents.refetch()}>Retry</Button></p>:<>
     <p className="text-sm text-muted-foreground tabular-nums" role="status">{documents.data.count} {documents.data.count===1?'document':'documents'}</p>
     {documents.data.rows.length ? (
       <ul className="divide-y divide-border border-y border-border">
         {documents.data.rows.map(doc => (
           <li key={doc.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 py-3">
             <div className="min-w-0 flex-1 basis-48">
               <h3 className="font-medium [overflow-wrap:anywhere]"><RecordName aria-current={selected===doc.id?'true':undefined} href={'/library?document='+encodeURIComponent(doc.id)}>{doc.filename}</RecordName></h3>
               <div className="flex flex-wrap items-center gap-2">
                 <p className="text-sm text-muted-foreground tabular-nums">{doc.category} · <time dateTime={doc.created_at}>{new Date(doc.created_at).toLocaleDateString()}</time></p>
                 <DocumentReadingStatus status={doc.status} />
               </div>
             </div>
             <div className="flex shrink-0 flex-wrap gap-2">
               {manager ? <RecordAction action="delete" disabled={actionBusy} label={`Delete document ${doc.filename}`} onClick={()=>showAction({id:doc.id,title:doc.filename,decision:"delete"})} /> :
                 <Button type="button" variant="ghost" disabled={actionBusy} aria-label={`Request deletion of ${doc.filename}`} onClick={()=>showAction({id:doc.id,title:doc.filename,decision:"request"})}>Request deletion</Button>}
             </div>
           </li>
         ))}
       </ul>
     ) : (
       <div className="space-y-2 py-2">
         <p className="text-sm text-muted-foreground">{search || filter ? "No documents match your search or category." : "No documents have been added to this Library."}</p>
         {(search || filter) && <Button type="button" variant="outline" onClick={() => { setSearch(""); setFilter(""); setPage(0); }}>Clear document filters</Button>}
       </div>
     )}
     {(page > 0 || documents.data.count > 20) && <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button><span className="text-sm text-muted-foreground tabular-nums">Page {page+1}</span><Button type="button" variant="outline" disabled={(page+1)*20>=documents.data.count} onClick={()=>setPage(page+1)}>Next</Button></div>}
    </>}
   </section>
   </div>
  </>}
  <Dialog open={!!action} onOpenChange={open=>{if(!open&&!actionBusy)setAction(null);}}><DialogContent><DialogHeader><DialogTitle>{action?.decision==='request'?'Request document deletion':action?.decision==='reject'?'Reject deletion request':'Delete document'}</DialogTitle><DialogDescription className="break-words">{action?.title}{action?.decision==='delete'?' will be removed from the organisation Library. This cannot be undone.':''}</DialogDescription></DialogHeader>
   <label className="block space-y-2"><span className="text-sm font-medium">{needsReason?'Reason':'Note (optional)'}</span><Textarea value={note} minLength={needsReason?5:undefined} maxLength={2000} disabled={actionBusy} onChange={e=>setNote(e.target.value)}/></label>
   {actionError&&<p role="alert" className="text-sm text-destructive break-words">{actionError}</p>}
   <DialogFooter className="flex-wrap gap-2"><Button type="button" variant="outline" disabled={actionBusy} onClick={()=>setAction(null)}>Cancel</Button><Button type="button" variant={action?.decision === "delete" ? "destructive" : "default"} disabled={actionBusy||(needsReason&&note.trim().length<5)} loading={actionBusy} onClick={()=>void handleAction()}>{action?.decision==='request'?'Submit request':action?.decision==='reject'?'Reject request':'Delete document'}</Button></DialogFooter>
  </DialogContent></Dialog>
 </div>;
}
export default function LibraryPage(){const {user,userProfile}=useAuth();return <Suspense fallback={<p role="status">Loading Library…</p>}><LibraryWorkspace key={[user?.uid,userProfile?.organizationId,userProfile?.role].join(':')}/></Suspense>;}
