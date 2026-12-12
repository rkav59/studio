'use client';
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useRef, useState } from 'react';
import { SavedDocumentPicker } from '@/components/documents/saved-document-picker';
import { uploadAndConvert, MAX_SOURCE_BYTES, type SavedDocument } from '@/lib/documents/library';
import { DOCUMENT_CATEGORIES, type DocumentCategory } from '@/lib/documents/categories';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { readSummaryDocument, SUMMARY_DOCUMENT_ACCEPT } from '@/lib/documents/read-summary-document';
import { MAX_AI_DOCUMENT_BYTES, MAX_AI_DOCUMENT_TEXT_BYTES, validateTaskInput } from '@/ai/document-input';
import { requestAiDraft } from '@/ai/request-draft';

export type AiDocumentUploadProps = { label: string; disabled?: boolean; maxCharacters?: number; context?: string; options?: readonly string[]; onImport: (text: string) => void; onBusyChange?: (busy: boolean) => void };
type Extraction = { extractedText: string; found: boolean; notes: string };
export function AiDocumentUpload({ label, disabled, maxCharacters=3000, context, options, onImport, onBusyChange }: AiDocumentUploadProps) {
  const id=useId(); const input=useRef<HTMLInputElement>(null); const controller=useRef<AbortController>();
  const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [name,setName]=useState(''); const [draft,setDraft]=useState<Extraction|null>(null);
  const [workbook,setWorkbook]=useState<File|null>(null),[category,setCategory]=useState('');
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;if(controller.current){controller.current.abort();controller.current=undefined;onBusyChange?.(false);}};},[onBusyChange]);
  async function read(file: File, selectedCategory?:DocumentCategory) {
    if (controller.current) return;
    const abort=new AbortController(); controller.current=abort;
    setBusy(true); setError(''); setDraft(null); setName(file.name); onBusyChange?.(true);
    try {
      const isWorkbook=file.name.toLowerCase().endsWith('.xlsx');
      if(isWorkbook&&!selectedCategory)throw Error('Choose a Library category for this workbook.');
      if (!file.size) throw Error('Choose a non-empty document.');
      if (file.size > (isWorkbook ? MAX_SOURCE_BYTES : MAX_AI_DOCUMENT_BYTES)) throw Error(isWorkbook ? 'Choose an Excel workbook up to 10 MB.' : 'Choose a document smaller than 3 MB.');
      let conversionNote='';
      let source: {pdfBase64: string} | {documentText: string};
      if (isWorkbook) {
        const document=await uploadAndConvert(file,selectedCategory!);
        if (!active.current || abort.signal.aborted) return;
        if (document.status!=='ready' || !document.markdown?.trim()) throw Error('The Excel workbook could not be read. Open the Library to retry reading the document.');
        source={documentText:document.markdown};
        conversionNote=document.warning||'';
        if (new TextEncoder().encode(document.markdown).length > MAX_AI_DOCUMENT_TEXT_BYTES) throw Error('The workbook is saved in the Library, but contains too much text for field extraction. Upload a copy containing only the relevant sheets or rows.');
      } else if (file.name.toLowerCase().endsWith('.pdf')) {
        const pdfBase64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader(); reader.onload=()=>resolve(String(reader.result).split(',')[1]); reader.onerror=()=>reject(Error('Could not read this PDF.')); reader.readAsDataURL(file);});
        source={pdfBase64};
      } else source={documentText:await readSummaryDocument(file)};
      if (!active.current || abort.signal.aborted) return;
      const guidance=options ? `Return exactly one of: ${options.join(', ')}. ${context||''}` : context||'';
      const payload={fieldLabel:label,maxCharacters,context:(guidance+(conversionNote ? ' Source conversion note: '+conversionNote : '')).slice(0,4000),...source};
      validateTaskInput('extractDocumentField',payload);
      const result=await requestAiDraft('extractDocumentField',payload,{signal:abort.signal}) as Extraction;
      if (!active.current || abort.signal.aborted) return;
      if (!result.found || !result.extractedText.trim()) throw Error(`No information relevant to ${label} was found. Your field has not changed.`);
      if (result.extractedText.length > maxCharacters) throw Error('The extracted text exceeds the field limit. Choose a more focused document.');
      if (options && !options.includes(result.extractedText.trim())) throw Error('The document does not identify an available option. Your field has not changed.');
      setDraft({...result,notes:[conversionNote,result.notes].filter(Boolean).join(" ")});
    } catch (cause) { if(active.current && !abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not extract information. Please retry.'); }
    finally { controller.current=undefined; if(active.current){setBusy(false);onBusyChange?.(false);} }
  }
  async function readSaved(document: SavedDocument) {
    if (controller.current) return;
    const abort=new AbortController();controller.current=abort;
    setBusy(true);setError('');setDraft(null);setName(document.filename);onBusyChange?.(true);
    try {
      const guidance=options ? `Return exactly one of: ${options.join(', ')}. ${context||''}` : context||'';
      const payload={fieldLabel:label,maxCharacters,context:(guidance+' Source conversion note: '+(document.warning||'None')).slice(0,4000),documentText:document.markdown!};
      validateTaskInput('extractDocumentField',payload);
      const result=await requestAiDraft('extractDocumentField',payload,{signal:abort.signal}) as Extraction;
      if(!active.current || abort.signal.aborted)return;
      if(!result.found || !result.extractedText.trim())throw Error(`No information relevant to ${label} was found. Your field has not changed.`);
      if(result.extractedText.length>maxCharacters)throw Error('The extracted text exceeds the field limit. Choose a more focused document.');
      if(options && !options.includes(result.extractedText.trim()))throw Error('The document does not identify an available option. Your field has not changed.');
      setDraft(result);
    } catch(cause){if(active.current&&!abort.signal.aborted)setError(cause instanceof Error?cause.message:'Could not extract information.');}
    finally{controller.current=undefined;if(active.current){setBusy(false);onBusyChange?.(false);}}
  }
  // Document import is useful for substantial narrative evidence, not short answers or selections.
  if (options || maxCharacters < 500 || /^(?:country|site(?:\s*\/\s*location|\s+or\s+location)?|location|name|email|phone|date|job role|status|category)$/i.test(label.trim())) return null;
  return <div className="min-w-0 space-y-2">
    <input hidden ref={input} id={id} type="file" style={{display:'none'}} tabIndex={-1} accept={SUMMARY_DOCUMENT_ACCEPT+',.xlsx'} disabled={disabled||busy} aria-label={`Upload document for ${label}`} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file){if(file.name.toLowerCase().endsWith('.xlsx')){setWorkbook(file);setCategory('');}else void read(file);}}} />
    <Button type="button" variant="outline" size="sm" disabled={disabled||busy} loading={busy} aria-describedby={`${id}-help`} onClick={()=>input.current?.click()}><Upload className="mr-2 h-4 w-4" aria-hidden="true" />{busy?'Extracting information.':'Upload document'}</Button>
    <p id={`${id}-help`} className="text-xs text-muted-foreground">Extract information for {label}. Excel (.xlsx) up to 10 MB; PDF (including scans), Word, TXT, CSV or Markdown up to 3 MB. Excel documents are saved in your organisation’s Library for reuse. Content is sent to AI for extraction. Save older .xls files as .xlsx first.</p>
    {workbook&&<section className="app-card space-y-3 rounded-lg bg-card p-3" aria-label="Choose a Library category"><p className="text-sm break-words">{workbook.name}</p><label className="block space-y-1"><span className="text-sm font-medium">Document category</span><NativeSelect value={category} disabled={disabled||busy} onChange={e=>setCategory(e.target.value)}><option value="" disabled>Choose a category</option>{DOCUMENT_CATEGORIES.map(value=><option key={value} value={value}>{value}</option>)}</NativeSelect></label><div className="flex flex-wrap gap-2"><Button type="button" disabled={!category||disabled||busy} onClick={()=>{const file=workbook;setWorkbook(null);void read(file,category as DocumentCategory);}}>Add and read document</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>setWorkbook(null)}>Cancel</Button></div></section>}
    <SavedDocumentPicker disabled={disabled||busy} onSelect={readSaved} />
    {busy && <p role="status" className="break-words text-sm">Reading {name} and finding relevant information.</p>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    {draft && <section className="min-w-0 space-y-3 rounded-lg border bg-muted/20 p-3" aria-label={`Review extracted ${label}`}><h4 className="text-sm font-semibold">Review extracted information</h4><p className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-sm">{draft.extractedText}</p>{draft.notes && <p className="break-words text-xs text-muted-foreground">{draft.notes}</p>}<div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={disabled} onClick={()=>{onImport(draft.extractedText);setDraft(null);}}>Use extracted text</Button><Button type="button" variant="outline" size="sm" onClick={()=>setDraft(null)}>Discard</Button></div><p className="text-xs text-muted-foreground">Using this text replaces the field. No business record is saved.</p></section>}
  </div>;
}

