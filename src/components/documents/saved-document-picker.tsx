'use client';
import { SearchField } from "@/components/ui/search-field";
import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { DOCUMENT_CATEGORIES } from '@/lib/documents/categories';
import { listDocuments, loadSavedDocument, type SavedDocument } from '@/lib/documents/library';
import { Button } from '@/components/ui/button';

export function SavedDocumentPicker({disabled,onSelect,maxBytes=192000}:{disabled?:boolean;onSelect:(document:SavedDocument)=>Promise<void>|void;maxBytes?:number}) {
  const id=useId(); const {user,userProfile}=useAuth();
  const [category,setCategory]=useState(''),[open,setOpen]=useState(false),[search,setSearch]=useState(''),[page,setPage]=useState(0),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const documents=useQuery({queryKey:['saved-documents',user?.uid,userProfile?.organizationId,search,page,'ready',category],queryFn:()=>listDocuments(search,page,true,category),enabled:open&&!!user&&!!userProfile,retry:false});
  async function chooseDocument(){
    if(!selected||busy)return;setBusy(true);setError('');
    try{const doc=await loadSavedDocument(selected);if(doc.status!=='ready'||!doc.markdown)throw Error('This document is not ready yet.');if(new TextEncoder().encode(doc.markdown).length>maxBytes)throw Error('This document is too large for field extraction. Add a shorter section to the Library (up to 192 KB of extracted text).');await onSelect(doc);setOpen(false);}catch(cause){setError(cause instanceof Error?cause.message:'Could not open the document.');}finally{setBusy(false);}
  }
  return <div className="min-w-0 space-y-2">
    <Button type="button" size="sm" variant="outline" disabled={disabled||busy} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>Use Library document</Button>
    {open&&<section id={id} className="min-w-0 space-y-3 rounded-lg bg-muted/20 p-3" aria-label="Choose a Library document">
      <SearchField placeholder="Search Library documents" aria-label="Search Library documents" value={search} maxLength={160} disabled={busy||disabled} onChange={e=>{setSearch(e.target.value);setPage(0);setSelected('');}} />
      <label className="block space-y-1"><span className="text-sm">Document category</span><select className="min-h-11 w-full rounded-lg bg-card px-3" value={category} disabled={busy||disabled} onChange={e=>{setCategory(e.target.value);setPage(0);setSelected('');}}><option value="">All categories</option>{DOCUMENT_CATEGORIES.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
      {documents.isPending?<p role="status">Loading Library documents…</p>:documents.isError?<p role="alert">Library documents are unavailable. <Button type="button" variant="outline" onClick={()=>void documents.refetch()}>Retry</Button></p>:documents.data.rows.length?<>
        <label className="block space-y-1"><span className="text-sm">Library document</span><select className="w-full min-w-0 p-3 text-base" value={selected} disabled={busy||disabled} onChange={e=>setSelected(e.target.value)}><option value="">Choose a document</option>{documents.data.rows.map(doc=><option key={doc.id} value={doc.id}>{doc.filename} · {doc.category}</option>)}</select></label>
        <div className="flex flex-wrap gap-2"><Button type="button" disabled={!selected||busy||disabled} loading={busy} onClick={()=>void chooseDocument()}>Read for this field</Button><Button type="button" variant="outline" disabled={!page||busy} onClick={()=>{setPage(page-1);setSelected('');}}>Previous</Button><Button type="button" variant="outline" disabled={(page+1)*20>=documents.data.count||busy} onClick={()=>{setPage(page+1);setSelected('');}}>Next</Button></div>
      </>:<p className="text-sm text-muted-foreground">No readable documents match. Add a document to the Library or choose another category.</p>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>}
  </div>;
}
