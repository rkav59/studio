'use client';
import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { listDocuments, loadSavedDocument, type SavedDocument } from '@/lib/documents/library';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
export function SavedDocumentPicker({disabled,onSelect,maxBytes=192000}:{disabled?:boolean;onSelect:(document:SavedDocument)=>Promise<void>|void;maxBytes?:number}) {
  const id=useId(); const {user,userProfile}=useAuth();
  const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[page,setPage]=useState(0),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const documents=useQuery({queryKey:['saved-documents',user?.uid,userProfile?.organizationId,search,page,'ready'],queryFn:()=>listDocuments(search,page,true),enabled:open&&!!user&&!!userProfile,retry:false});
  async function chooseDocument(){
    if(!selected||busy)return;setBusy(true);setError('');
    try{const doc=await loadSavedDocument(selected);if(doc.status!=='ready'||!doc.markdown)throw Error('This document is not ready yet.');if(new TextEncoder().encode(doc.markdown).length>maxBytes)throw Error('This document is too large for field extraction. Convert a shorter section (up to 192 KB of Markdown).');await onSelect(doc);setOpen(false);}catch(cause){setError(cause instanceof Error?cause.message:'Could not open the document.');}finally{setBusy(false);}
  }
  return <div className="min-w-0 space-y-2">
    <Button type="button" size="sm" variant="outline" disabled={disabled||busy} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>Use saved document</Button>
    {open&&<section id={id} className="min-w-0 space-y-3 rounded-lg bg-muted/20 p-3" aria-label="Choose a saved document">
      <Input placeholder="Search saved documents" type="search" aria-label="Search saved documents" value={search} maxLength={160} disabled={busy||disabled} onChange={e=>{setSearch(e.target.value);setPage(0);setSelected('');}} />
      {documents.isPending?<p role="status">Loading saved documents…</p>:documents.isError?<p role="alert">Saved documents are unavailable. <Button type="button" variant="outline" onClick={()=>void documents.refetch()}>Retry</Button></p>:documents.data.rows.length?<>
        <label className="block space-y-1"><span className="text-sm">Saved document</span><select className="w-full min-w-0 p-3 text-base" value={selected} disabled={busy||disabled} onChange={e=>setSelected(e.target.value)}><option value="">Choose a document</option>{documents.data.rows.map(doc=><option key={doc.id} value={doc.id}>{doc.filename}</option>)}</select></label>
        <div className="flex flex-wrap gap-2"><Button type="button" disabled={!selected||busy||disabled} loading={busy} onClick={()=>void chooseDocument()}>Read for this field</Button><Button type="button" variant="outline" disabled={!page||busy} onClick={()=>{setPage(page-1);setSelected('');}}>Previous</Button><Button type="button" variant="outline" disabled={(page+1)*20>=documents.data.count||busy} onClick={()=>{setPage(page+1);setSelected('');}}>Next</Button></div>
      </>:<p className="text-sm text-muted-foreground">No converted documents found. Save a document in Document AI first.</p>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>}
  </div>;
}
