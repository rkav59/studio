'use client';
import * as React from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/auth-context';
import { SendHorizontal } from 'lucide-react';
import { AiStatus } from '@/components/ai-recommendations/ai-status';
import { AiDocumentUpload } from '@/components/ai-recommendations/ai-document-upload';
import { useAiUploads } from '@/components/ai-recommendations/ai-field-upload';
import { requestAiDraft } from '@/ai/request-draft';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

type Source={id:string;title:string;href:string;reference:string};
type Message={role:'user'|'assistant';text:string;sources?:Source[];retrievalState?:string};
export function Mimo({name}:{name?:string|null}) {
  const {user,userProfile}=useAuth();
  const scope=[user?.uid,userProfile?.organizationId,userProfile?.role].join(':');
  const currentScope=React.useRef(scope);currentScope.current=scope;
  React.useEffect(()=>{setMessages([]);setText('');setDocumentContext('');setError('');},[scope]);
  const [messages,setMessages]=React.useState<Message[]>([]);
  const [text,setText]=React.useState(''); const [documentContext,setDocumentContext]=React.useState('');
  const [busy,setBusy]=React.useState(false); const [error,setError]=React.useState('');
  const {uploading,onUploadBusyChange}=useAiUploads();
  const locked=React.useRef(false); const bottom=React.useRef<HTMLDivElement>(null);
  React.useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest'});},[messages]);
  async function send(event:React.FormEvent) {
    event.preventDefault(); const request=text.trim(); if(!request||locked.current||uploading)return;
    locked.current=true;setBusy(true);setError('');const requestScope=scope;
    try {
      const history=messages.slice(-6).map(m=>`${m.role}: ${m.text}`).join('\n\n').slice(-1000);
      const result=await requestAiDraft('askMimo',{request,...(documentContext?{documentContext}:{}),...(history?{conversation:history}:{})}) as {draft:string;librarySources?:Source[];retrievalState?:string};
      if(currentScope.current!==requestScope)return;
      setMessages(previous=>[...previous,{role:'user',text:request},{role:'assistant',text:result.draft,sources:result.librarySources,retrievalState:result.retrievalState}]);setText('');setDocumentContext('');
    } catch(cause){if(currentScope.current===requestScope)setError(cause instanceof Error?cause.message:'Could not receive the assistant response. Retry.');}
    finally {locked.current=false;setBusy(false);}
  }
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
    <AiStatus compact />
    <div role="log" aria-label="Mimo conversation" aria-live="polite" className="min-h-0 flex-1 space-y-4 overflow-y-auto">
      {!messages.length&&<div className="space-y-3 py-4"><h2 className="text-lg font-semibold">How can I help{name?`, ${name.split(' ')[0]}`:''}?</h2><p className="text-sm text-muted-foreground">Ask a SHE question or upload supporting documents. Review guidance before use.</p><div className="flex flex-wrap gap-2">{['Draft a toolbox talk','Help identify hazards','Review incident causes'].map(s=><Button key={s} variant="outline" className="h-auto whitespace-normal" onClick={()=>setText(s)}>{s}</Button>)}</div></div>}
      {messages.map((m,i)=><article key={i} className={`min-w-0 rounded-xl p-4 ${m.role==='user'?'ml-3 bg-blue-50 dark:bg-blue-950':'app-card bg-card'}`}><h3 className="mb-2 text-sm font-medium">{m.role==='user'?'You':'Mimo'}</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.text}</p>{m.sources?.length ? <nav aria-label="Workspace sources supplied to Mimo" className="mt-3 space-y-2"><h4 className="text-sm font-medium">Sources</h4><ul className="space-y-2">{m.sources.map((source,index)=><li key={source.id+':'+index}><Link className="text-sm text-primary underline underline-offset-4" href={source.href}>{source.reference}: {source.title}</Link></li>)}</ul></nav>:m.retrievalState==='partial'?<p className="mt-3 text-xs text-muted-foreground">Some workspace sources could not be searched. The response uses the available evidence.</p>:m.retrievalState==='unavailable'?<p className="mt-3 text-xs text-muted-foreground">Workspace search was unavailable. This response uses the information supplied in this conversation.</p>:m.retrievalState==='empty'?<p className="mt-3 text-xs text-muted-foreground">No relevant indexed documents or records were found.</p>:null}</article>)}<div ref={bottom}/>
    </div>
    <form onSubmit={send} className="max-h-[60dvh] shrink-0 space-y-3 overflow-y-auto p-1">
      <Label htmlFor="mimo-message">Message Mimo</Label><Textarea id="mimo-message" value={text} maxLength={4000} disabled={busy} onChange={e=>setText(e.target.value)} className="min-h-24 text-base" placeholder="Ask a SHE question."/>
      <AiDocumentUpload label="supporting context for Mimo" context={text||'Extract the key operational facts needed to answer a SHE question.'} maxCharacters={3000} disabled={busy||uploading} onBusyChange={onUploadBusyChange} onImport={setDocumentContext}/>
      {documentContext&&<div className="space-y-2"><Label htmlFor="mimo-document-context">Document context</Label><Textarea id="mimo-document-context" value={documentContext} maxLength={3000} disabled={busy} onChange={e=>setDocumentContext(e.target.value)} className="text-base"/><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>setDocumentContext('')}>Remove document context</Button></div>}
      <div className="flex flex-wrap items-center justify-between gap-2">{messages.length>0?<Button type="button" variant="outline" disabled={busy||uploading} onClick={()=>{setMessages([]);setError('');setDocumentContext('');}}>New conversation</Button>:<span/>}<Button type="submit" size="icon" aria-label={busy?'Sending message':'Send message'} title="Send" disabled={!text.trim()||uploading} loading={busy}><SendHorizontal className="h-5 w-5" aria-hidden="true"/></Button></div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  </div>;
}
