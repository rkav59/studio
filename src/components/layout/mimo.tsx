"use client";
import { RecordMenuButton } from "@/components/ui/record-menu";
import { SearchField } from "@/components/ui/search-field";
import * as React from "react";
import { ArrowUp, ArrowDown, Plus, Square, PanelLeft, SquarePen, Maximize2, Minimize2, ChevronRight, ChevronLeft, ChevronDown, Copy, Check, RefreshCw, Pencil, Volume2, X, FileText, Pin, Trash2, Download, Link2, Library } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuCheckboxItem,DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MemoryDialog, type Correction } from "@/components/mimo/memory-dialog";
import { SuggestionFeedback } from "@/components/mimo/suggestion-feedback";
import { MimoAttachment } from "@/components/mimo/attachment";
import { mimoWorkflows, type MimoWorkflow } from "@/lib/mimo/workflow-context";
import { ChatMarkdown } from "@/components/mimo/markdown";
import { chatApi,uploadChatFile,downloadChatFile,streamChat } from "@/lib/mimo/chat-client";
import { chatPath,branchLeaf,type Chat,type ChatMessage,type ChatFile,type ChatSource } from "@/lib/mimo/chat-types";
import { listDocuments,DOCUMENT_ACCEPT,type DocumentSummary } from "@/lib/documents/library";

type Summary=Pick<Chat,"id"|"title"|"pinned"|"archived"|"updated_at">;
function Icon({label,onClick,children,disabled=false,pressed}:{label:string;onClick?:()=>void;children:React.ReactNode;disabled?:boolean;pressed?:boolean}){
 return <button type="button" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick} disabled={disabled} className={"inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 [&_svg]:h-[18px] [&_svg]:w-[18px] "+(pressed?"bg-muted text-foreground":"")}>{children}</button>;
}
export function Mimo({ name, onClose, fullPage = false, embedded = false, initialPrompt = "", workflow, suggestedDocument, onUse }: {
 name?: string | null;
 onClose?: () => void;
 fullPage?: boolean;
 embedded?: boolean;
 initialPrompt?: string;
 workflow?: MimoWorkflow;
 suggestedDocument?: DocumentSummary;
 onUse?: (text: string) => void;
}) {
 const task = workflow ? mimoWorkflows[workflow] : null;
 const {user,userProfile}=useAuth(),scope=[user?.uid,userProfile?.organizationId,userProfile?.role].join(":");
 const [memory, setMemory] = React.useState<{ scope: string; correction?: Correction }>();
 const scopeRef=React.useRef(scope);scopeRef.current=scope;
 const [chat,setChat]=React.useState<Chat|null>(null),[files,setFiles]=React.useState<ChatFile[]>([]),[draft,setDraft]=React.useState(initialPrompt),[selected,setSelected]=React.useState<string[]>([]);
 const [busy,setBusy]=React.useState(false),[working,setWorking]=React.useState(false),[error,setError]=React.useState(""),[stage,setStage]=React.useState("Thinking…");
 const [history,setHistory]=React.useState(false),[chats,setChats]=React.useState<Summary[]>([]),[query,setQuery]=React.useState(""),[archived,setArchived]=React.useState(false),[offset,setOffset]=React.useState(0),[historyRevision,setHistoryRevision]=React.useState(0),[historyBusy,setHistoryBusy]=React.useState(false);
 const [expanded,setExpanded]=React.useState(false),[workspace,setWorkspace]=React.useState(true),[temporary,setTemporary]=React.useState(embedded),[notice,setNotice]=React.useState("");
 const [library,setLibrary]=React.useState(false),[libraryQuery,setLibraryQuery]=React.useState(""),[libraryPage,setLibraryPage]=React.useState(0),[libraryRows,setLibraryRows]=React.useState<DocumentSummary[]>([]),[libraryCount,setLibraryCount]=React.useState(0),[libraryBusy,setLibraryBusy]=React.useState(false);
 const [rename,setRename]=React.useState<Summary|null>(null),[title,setTitle]=React.useState(""),[deleting,setDeleting]=React.useState<Summary|null>(null),[preview,setPreview]=React.useState<ChatFile|null>(null),[previewLoading,setPreviewLoading]=React.useState<string|null>(null);
 const [editing,setEditing]=React.useState<string|null>(null),[editText,setEditText]=React.useState(""),[copied,setCopied]=React.useState(""),[speaking,setSpeaking]=React.useState(""),[scrolled,setScrolled]=React.useState(false);
 const abort=React.useRef<AbortController|null>(null),lock=React.useRef(false),activeChat=React.useRef<Chat|null>(null),fileInput=React.useRef<HTMLInputElement>(null),textarea=React.useRef<HTMLTextAreaElement>(null),viewport=React.useRef<HTMLDivElement>(null),follow=React.useRef(true),loadSequence=React.useRef(0);
 activeChat.current=chat;
 const path=chat?chatPath(chat.messages,chat.active_leaf):[];
 const running=busy||!!(chat?.generating&&Date.parse(chat.run_until||"")>Date.now());
 const report=(cause:unknown)=>setError(cause instanceof Error?cause.message:"This action could not be completed. Please retry.");
 const safe=async(work:()=>Promise<void>)=>{setError("");try{await work();}catch(cause){report(cause);}};
 React.useEffect(()=>{abort.current?.abort();lock.current=false;setChat(null);setFiles([]);setDraft(initialPrompt);setSelected([]);setChats([]);setHistory(false);setError("");setBusy(false);setWorking(false);setLibrary(false);setLibraryRows([]);setPreview(null);setRename(null);setDeleting(null);setNotice("");setSpeaking("");loadSequence.current++;return()=>{abort.current?.abort();if(typeof speechSynthesis!=="undefined")speechSynthesis.cancel();};},[scope,initialPrompt]);
 React.useEffect(()=>{const node=textarea.current;if(node){node.style.height="auto";node.style.height=Math.min(node.scrollHeight,180)+"px";}},[draft,expanded]);
 React.useEffect(()=>{if(follow.current&&viewport.current)viewport.current.scrollTop=viewport.current.scrollHeight;},[chat?.messages,stage,expanded]);
 React.useEffect(()=>{if(!history||!user)return;let live=true;const currentScope=scope;setHistoryBusy(true);const timer=setTimeout(()=>{void chatApi("conversations?q="+encodeURIComponent(query)+"&archived="+(archived?"1":"0")+"&offset="+offset).then(r=>{if(live&&scopeRef.current===currentScope)setChats(r.chats);}).catch(c=>{if(live)report(c);}).finally(()=>{if(live)setHistoryBusy(false);});},250);return()=>{live=false;clearTimeout(timer);};},[history,query,archived,offset,scope,user,chat?.updated_at,historyRevision]);
 React.useEffect(()=>{if(!library)return;let live=true;setLibraryBusy(true);const timer=setTimeout(()=>{void listDocuments(libraryQuery,libraryPage,true).then(r=>{if(live){setLibraryRows(r.rows);setLibraryCount(r.count);}}).catch(c=>{if(live)report(c);}).finally(()=>{if(live)setLibraryBusy(false);});},250);return()=>{live=false;clearTimeout(timer);};},[library,libraryQuery,libraryPage,scope]);
 React.useEffect(()=>{if(!chat?.generating||busy)return;const id=chat.id,currentScope=scope;const timer=setInterval(()=>{void chatApi("conversations/"+id).then(r=>{if(scopeRef.current===currentScope&&activeChat.current?.id===id){setChat(r.chat);setFiles(r.files);}}).catch(()=>{});},3000);return()=>clearInterval(timer);},[chat?.id,chat?.generating,busy,scope]);
 async function openChat(id:string){if(running||working)return;const seq=++loadSequence.current,currentScope=scope;setWorking(true);setStage("Opening conversation…");try{const r=await chatApi("conversations/"+id);if(seq!==loadSequence.current||currentScope!==scopeRef.current)return;setChat(r.chat);setFiles(r.files);setSelected([]);setDraft("");setEditing(null);setHistory(false);setError("");if(fullPage)window.history.replaceState(null,"","/mimo?chat="+encodeURIComponent(id));follow.current=true;}finally{if(currentScope===scopeRef.current)setWorking(false);}}
 React.useEffect(()=>{if(!fullPage||!user)return;const id=new URLSearchParams(window.location.search).get("chat");if(id&&/^[a-f0-9-]{36}$/.test(id))void safe(()=>openChat(id));},[fullPage,scope,user]);
 async function ensureChat(){if(activeChat.current)return activeChat.current;const currentScope=scope,r=await chatApi("conversations","POST",{temporary});if(currentScope!==scopeRef.current)throw Error("Your account changed. Please try again.");activeChat.current=r.chat;setChat(r.chat);return r.chat as Chat;}
 async function newChat(){if(running||working)return;const old=activeChat.current;if(old?.temporary)await chatApi("conversations/"+old.id,"DELETE");setChat(null);activeChat.current=null;setFiles([]);setSelected([]);setDraft("");setEditing(null);setHistory(false);setError("");if(fullPage)window.history.replaceState(null,"","/mimo");textarea.current?.focus();}
 async function mutate(target:Summary,body:unknown){const currentScope=scope;await chatApi("conversations/"+target.id,"PATCH",body);if(currentScope!==scopeRef.current)return;if(activeChat.current?.id===target.id){const r=await chatApi("conversations/"+target.id);if(currentScope!==scopeRef.current)return;setChat(r.chat);setFiles(r.files);}setHistoryRevision(previous=>previous+1);}
 async function send(text=draft,parentId=chat?.active_leaf??null,attached=selected,regenerateId?:string){
  if(lock.current||working||running||(!text.trim()&&!attached.length&&!regenerateId))return;
  lock.current=true;setBusy(true);setError("");setStage("Connecting…");follow.current=true;const currentScope=scope;let accepted=false;
  const controller=new AbortController();abort.current=controller;
  try{const target=await ensureChat();await streamChat({chatId:target.id,prompt:text,parentId,attachments:attached,...(regenerateId?{regenerateId}:{}),useWorkspace:workspace},controller.signal,event=>{
   if(scopeRef.current!==currentScope)return;
   if(event.type==="meta"){accepted=true;setDraft("");setSelected([]);setEditing(null);const u=event.user as ChatMessage,answerId=event.answerId as string;
    setChat(previous=>previous?{...previous,title:String(event.title),active_leaf:answerId,generating:answerId,run_until:new Date(Date.now()+240000).toISOString(),messages:[...previous.messages.filter(m=>m.id!==u.id),u,{id:answerId,parentId:u.id,role:"assistant",text:"",sources:[],status:"processing",createdAt:new Date().toISOString()}]}:previous);
   }else if(event.type==="stage")setStage(String(event.text));
   else if(event.type==="delta")setChat(previous=>previous?{...previous,messages:previous.messages.map(m=>m.id===previous.generating?{...m,text:m.text+String(event.text)}:m)}:previous);
   else if(event.type==="sources"){setChat(previous=>previous?{...previous,messages:previous.messages.map(m=>m.id===previous.generating?{...m,sources:event.sources as ChatSource[]}:m)}:previous);if(["partial","unavailable"].includes(String(event.retrievalState)))setNotice("Some workspace sources could not be searched. Review the supplied evidence.");}
   else if(event.type==="error")setError(String(event.message));
   else if(event.type==="done")setChat(previous=>previous?{...previous,generating:null,updated_at:new Date().toISOString(),messages:previous.messages.map(m=>m.id===previous.generating?{...m,status:event.status as ChatMessage["status"]}:m)}:previous);
  });}catch(cause){if(!controller.signal.aborted&&scopeRef.current===currentScope)report(cause);}
  finally{
   if(scopeRef.current===currentScope){
    const id=activeChat.current?.id;
    if(id)try{
     const result=await chatApi("conversations/"+id);
     if(scopeRef.current===currentScope&&activeChat.current?.id===id){setChat(result.chat);setFiles(result.files);}
    }catch{ /* Keep the streamed response if refreshing the saved chat fails. */ }
    if(scopeRef.current===currentScope){
     setBusy(false);lock.current=false;abort.current=null;
     if(!accepted&&controller.signal.aborted)setNotice("Response stopped.");
    }
   }
  }
 }
 async function stop(){abort.current?.abort();if(chat)await chatApi("conversations/"+chat.id,"PATCH",{action:"stop"});setChat(previous=>previous?{...previous,generating:null,messages:previous.messages.map(m=>m.id===previous.generating?{...m,status:"stopped"}:m)}:previous);}
 async function upload(picked:FileList|null){if(!picked?.length||working||running)return;const incoming=Array.from(picked);if(selected.length+incoming.length>5)throw Error("Attach up to five files per message.");const bytes=files.filter(f=>selected.includes(f.id)).reduce((n,f)=>n+(f.source_bytes||0),0)+incoming.reduce((n,f)=>n+f.size,0);if(bytes>20*1024*1024)throw Error("Keep attachments under 20 MB per message.");setWorking(true);setStage("Preparing uploads…");const currentScope=scope;
  try{const target=await ensureChat();for(const file of incoming){const result=await uploadChatFile(target.id,file,phase=>{if(scopeRef.current===currentScope)setStage(phase+" "+file.name);});if(currentScope!==scopeRef.current)return;setFiles(previous=>[...previous,result]);setSelected(previous=>[...previous,result.id]);}}finally{if(currentScope===scopeRef.current){setWorking(false);setStage("");}if(fileInput.current)fileInput.current.value="";}
 }
 async function addLibrary(doc:DocumentSummary){const currentScope=scope;if(running||working)return;if(selected.length>=5)throw Error("Attach up to five files per message.");const existing=files.find(file=>file.library_id===doc.id);if(existing){setSelected(previous=>[...new Set([...previous,existing.id])]);setLibrary(false);return;}setWorking(true);setStage("Preparing Library document…");try{const target=await ensureChat(),r=await chatApi("attachments","POST",{chatId:target.id,libraryId:doc.id});if(currentScope!==scopeRef.current)return;setFiles(previous=>[...previous,r.file]);setSelected(previous=>[...previous,r.file.id]);setLibrary(false);}finally{if(currentScope===scopeRef.current)setWorking(false);}}
 async function copy(text:string,id:string){await navigator.clipboard.writeText(text);setCopied(id);setTimeout(()=>setCopied(""),1800);}
 function exportChat(){if(!chat)return;const text="# "+chat.title+"\n\n"+path.map(m=>"## "+(m.role==="user"?"You":"Mimo")+"\n\n"+m.text+(m.sources?.length?"\n\n"+m.sources.map(s=>"- "+s.reference+": "+s.title+" ("+window.location.origin+s.href+")").join("\n"):"")).join("\n\n");const url=URL.createObjectURL(new Blob([text],{type:"text/markdown;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="Mimo-chat.md";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function read(message:ChatMessage){if(typeof speechSynthesis==="undefined"){setNotice("Read aloud is unavailable in this browser.");return;}speechSynthesis.cancel();if(speaking===message.id){setSpeaking("");return;}const utterance=new SpeechSynthesisUtterance(message.text);utterance.onend=()=>setSpeaking("");utterance.onerror=()=>setSpeaking("");setSpeaking(message.id);speechSynthesis.speak(utterance);}
 async function viewFile(file:ChatFile){
  setPreview(file);
  setPreviewLoading(file.id);
  const currentScope=scope;
  try {
   const response=await chatApi("attachments/"+file.id);
   if(currentScope===scopeRef.current)setPreview(previous=>previous?.id===file.id?response.file:previous);
  } catch(cause) {
   if(currentScope===scopeRef.current)setPreview(previous=>previous?.id===file.id?{...previous,warning:cause instanceof Error?cause.message:"Preview unavailable."}:previous);
  } finally {
   if(currentScope===scopeRef.current)setPreviewLoading(previous=>previous===file.id?null:previous);
  }
 }
 const menu=(target:Summary)=><DropdownMenu><RecordMenuButton label={"Options for "+target.title} /><DropdownMenuContent className="z-[1700]" align="end"><DropdownMenuItem onSelect={()=>{setRename(target);setTitle(target.title);}}>Rename</DropdownMenuItem><DropdownMenuItem onSelect={()=>void safe(()=>mutate(target,{action:"pin",value:!target.pinned}))}>{target.pinned?"Unpin":"Pin chat"}</DropdownMenuItem><DropdownMenuItem onSelect={()=>void safe(()=>mutate(target,{action:"archive",value:!target.archived}))}>{target.archived?"Unarchive":"Archive"}</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>setDeleting(target)}><Trash2/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
 const ui=<div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground">
  {!embedded && <header className="flex shrink-0 items-center gap-1 border-b border-border bg-background/95 px-2 py-2 supports-[backdrop-filter]:bg-[var(--chrome-surface)] supports-[backdrop-filter]:backdrop-blur-[20px] sm:px-3">
   <DialogTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="Conversations" title="Conversations"><PanelLeft/></Button></DialogTrigger>
   <DropdownMenu><DropdownMenuTrigger asChild><button className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-lg font-medium hover:bg-muted focus-visible:ring-2">Mimo<ChevronDown className="h-4 w-4 text-muted-foreground"/></button></DropdownMenuTrigger><DropdownMenuContent className="z-[1700] w-64" align="start"><DropdownMenuCheckboxItem checked={workspace} onCheckedChange={setWorkspace}>Use workspace knowledge</DropdownMenuCheckboxItem><DropdownMenuCheckboxItem disabled={!!chat||running} checked={temporary} onCheckedChange={setTemporary}>Temporary chat</DropdownMenuCheckboxItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={() => setMemory({ scope })}>Manage memory</DropdownMenuItem><DropdownMenuItem disabled={!chat} onSelect={exportChat}><Download/>Export conversation</DropdownMenuItem><DropdownMenuItem disabled={!chat||chat.temporary} onSelect={()=>void safe(async()=>{await copy(window.location.origin+"/mimo?chat="+chat!.id,"link");setNotice("Private chat link copied. Only you can open it.");})}><Link2/>Copy private chat link</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
   {chat && <span className="min-w-0 flex-1 truncate px-1 text-sm text-muted-foreground" title={chat.title}>{chat.title}</span>}
   {!chat && <div className="flex-1"/>}<Icon label="New chat" disabled={running||working} onClick={()=>void safe(newChat)}><SquarePen/></Icon>
   {!fullPage&&<Icon label={expanded?"Exit expanded view":"Expand chat"} onClick={()=>setExpanded(!expanded)}>{expanded?<Minimize2/>:<Maximize2/>}</Icon>}
   {onClose&&!expanded&&<Icon label="Collapse Mimo" onClick={onClose}><ChevronRight/></Icon>}
  </header>}
  {!embedded&&(chat?.temporary||(!chat&&temporary))&&<p className="px-4 pb-2 text-center text-xs text-muted-foreground">Temporary chat · excluded from history; daily cleanup removes chats inactive for 24 hours.</p>}
  <div className="relative flex min-h-0 flex-1 overflow-hidden">
   <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
    <div ref={viewport} role="log" aria-label="Mimo conversation" aria-live="off" tabIndex={0} onScroll={()=>{const el=viewport.current;if(el){follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<100;setScrolled(!follow.current);}}} className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-py-3 px-4 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-6">
     <div className="mx-auto w-full min-w-0 max-w-3xl pb-6 pt-2">
      {!path.length ? (
        embedded ? <p className="py-4 text-sm text-muted-foreground">Edit the request below. Add the relevant details or attach evidence before sending.</p>
          : <div className="flex min-h-[25dvh] flex-col items-center justify-center gap-4 px-1 py-7 text-center">
            <h2 className="type-title">What can I help with{name?", "+name.split(" ")[0]:""}?</h2>
            <div className="flex flex-wrap justify-center gap-2">
              {(task ? [{ label: task.action, prompt: task.prompt }] : [
                { label: "Draft a toolbox talk", prompt: "Draft a toolbox talk" },
                { label: "Identify workplace hazards", prompt: "Identify workplace hazards" },
                { label: "Analyse incident details", prompt: "Analyse incident details" },
              ]).map(item => <button type="button" key={item.label} onClick={()=>{setDraft(item.prompt);textarea.current?.focus();}}
                className="min-h-11 rounded-[var(--radius-control)] border border-border bg-card px-4 py-2 text-sm hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{item.label}</button>)}
            </div>
          </div>
      ) : path.map(message=>{
       const siblings=chat!.messages.filter(m=>m.role===message.role&&m.parentId===message.parentId),version=siblings.findIndex(m=>m.id===message.id);
       return <article key={message.id} aria-label={message.role==="user"?"Your message":"Mimo response"} className={"my-6 min-w-0 "+(message.role==="user"?"ml-auto max-w-[90%]":"w-full")}>
        {message.role==="user"?editing===message.id?<div className="rounded-2xl bg-muted p-3"><textarea aria-label="Edit message" value={editText} maxLength={12000} onChange={e=>setEditText(e.target.value)} className="min-h-28 w-full resize-y rounded-lg bg-background p-3 text-base"/><div className="mt-2 flex justify-end gap-2"><Button variant="ghost" onClick={()=>setEditing(null)}>Cancel</Button><Button disabled={!editText.trim()||running} onClick={()=>void send(editText,message.parentId,message.attachments??[])}>Send</Button></div></div>:<div className="rounded-3xl bg-muted px-5 py-3"><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p></div>:<><p className="mb-2 text-xs font-medium text-muted-foreground">AI-generated response</p><ChatMarkdown text={message.text}/>{message.status==="processing"&&!message.text&&<p className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><span className="h-2 w-2 rounded-full bg-foreground motion-safe:animate-pulse"/>{stage||"Thinking…"}</p>}{message.status==="failed"&&<p className="text-sm text-destructive">Response interrupted. Retry it from the response menu.</p>}{message.status==="stopped"&&<p className="text-xs text-muted-foreground">Stopped</p>}</>}
        {!!message.attachments?.length&&<div className="my-2 flex min-w-0 flex-wrap gap-2">
          {message.attachments.map(id=>{const file=files.find(f=>f.id===id);return file ? <MimoAttachment key={id} file={file} onOpen={()=>void viewFile(file)}/> : null;})}
        </div>}
        {!!message.sources?.length&&<details className="mt-3 rounded-xl border border-border bg-muted/40 px-3 text-sm"><summary className="min-h-11 cursor-pointer py-3">{message.sources.length} workspace {message.sources.length===1?"source":"sources"}</summary><ul className="space-y-2 pb-3">{message.sources.map(source=><li key={source.reference}><a href={source.href} target="_blank" rel="noopener noreferrer" className="text-primary underline [overflow-wrap:anywhere]">{source.reference}: {source.title}</a></li>)}</ul></details>}
        {message.status !== "processing" && editing !== message.id && <div className={"mt-1 flex min-w-0 flex-wrap items-center gap-1 "+(message.role==="user"?"justify-end":"")}>
          {message.role==="assistant" && message.text && <Icon label={copied===message.id?"Copied":"Copy response"} onClick={()=>void safe(()=>copy(message.text,message.id))}>{copied===message.id?<Check/>:<Copy/>}</Icon>}
          {message.role==="assistant" && message.status==="complete" && message.text.trim() && onUse &&
            <Button type="button" size="sm" variant="outline" onClick={()=>onUse(message.text)}>Review for form</Button>}
          {message.role==="assistant" && chat && !chat.temporary && message.status==="complete" &&
            <SuggestionFeedback target={{ chatId: chat.id, messageId: message.id }} compact />}
          <DropdownMenu>
            <RecordMenuButton label={message.role==="user"?"Message actions":"Response actions"} />
            <DropdownMenuContent className="z-[1700]" align="start">
              {message.role==="user" ? <>
                <DropdownMenuItem disabled={!message.text} onSelect={()=>void safe(()=>copy(message.text,message.id))}><Copy/>Copy message</DropdownMenuItem>
                <DropdownMenuItem disabled={running||working} onSelect={()=>{setEditing(message.id);setEditText(message.text);}}><Pencil/>Edit message</DropdownMenuItem>
                {chat&&!chat.temporary&&message.text.trim()&&<DropdownMenuItem onSelect={()=>setMemory({scope,correction:{chatId:chat.id,messageId:message.id,text:message.text}})}>Remember this</DropdownMenuItem>}
              </> : <>
                <DropdownMenuItem disabled={running||working||!message.parentId} onSelect={()=>void send("",null,[],message.parentId??undefined)}><RefreshCw/>Regenerate response</DropdownMenuItem>
                <DropdownMenuItem disabled={!message.text} onSelect={()=>read(message)}><Volume2/>{speaking===message.id?"Stop reading":"Read aloud"}</DropdownMenuItem>
              </>}
              {siblings.length>1&&<>
                <DropdownMenuSeparator/>
                <DropdownMenuItem disabled={version<=0||running} onSelect={()=>void safe(()=>mutate(chat!,{action:"select",messageId:branchLeaf(chat!.messages,siblings[version-1].id)}))}><ChevronLeft/>Previous version</DropdownMenuItem>
                <DropdownMenuItem disabled={version===siblings.length-1||running} onSelect={()=>void safe(()=>mutate(chat!,{action:"select",messageId:branchLeaf(chat!.messages,siblings[version+1].id)}))}><ChevronRight/>Next version</DropdownMenuItem>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>
          {siblings.length>1&&<span className="text-xs text-muted-foreground">Version {version+1} of {siblings.length}</span>}
        </div>}
       </article>;
      })}
     </div>
    </div>
    {scrolled&&<div className="pointer-events-none absolute bottom-4 left-0 right-0 flex justify-center"><button type="button" aria-label="Jump to latest message" onClick={()=>{follow.current=true;viewport.current?.scrollTo({top:viewport.current.scrollHeight});setScrolled(false);}} className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-background shadow-card focus-visible:ring-2"><ArrowDown className="h-4 w-4"/></button></div>}
   </div>
  </div>
  {/* Reserve room for the scrollable response when the chat is inside a short sheet. */}
  <div className={(embedded ? "max-h-[min(50dvh,50%)] " : "max-h-[min(48dvh,48%)] ") + "shrink-0 overflow-y-auto px-2 pb-2 pt-2 sm:px-5"}><div className="mx-auto max-w-3xl">
   {notice&&<div role="status" className="mb-2 flex items-center gap-2 rounded-xl bg-muted px-3 text-xs"><p className="flex-1 py-2">{notice}</p><Icon label="Dismiss notice" onClick={()=>setNotice("")}><X/></Icon></div>}
   {error&&<div role="alert" className="mb-2 flex items-start gap-1 rounded-xl bg-destructive/10 px-3 text-sm text-destructive"><p className="min-w-0 flex-1 py-3 [overflow-wrap:anywhere]">{error}</p><Icon label="Dismiss error" onClick={()=>setError("")}><X/></Icon></div>}
   {task && path.length>0 && !draft.trim() && !running && <Button type="button" variant="ghost" className="mb-1 min-h-11 max-w-full whitespace-normal text-left" onClick={()=>{setDraft(task.prompt);textarea.current?.focus();}}>{task.action}</Button>}
   <form aria-label="Mimo message composer" onSubmit={e=>{e.preventDefault();e.stopPropagation();void send();}} className="rounded-[var(--radius-sheet)] border border-border bg-card px-3 pb-2 pt-3 focus-within:ring-2 focus-within:ring-ring/40">
    {suggestedDocument && !files.some(file=>file.library_id===suggestedDocument.id&&selected.includes(file.id)) && <Button type="button" variant="ghost" className="mb-1 min-h-11 max-w-full justify-start" disabled={working||running}
      onClick={()=>void safe(()=>addLibrary(suggestedDocument))}><Library className="shrink-0"/><span className="truncate">Attach {suggestedDocument.filename}</span></Button>}
    {!!selected.length&&<div className="mb-2 flex max-h-28 min-w-0 flex-wrap gap-2 overflow-y-auto">
      {selected.map(id=>{const file=files.find(f=>f.id===id);return file ? <MimoAttachment key={id} file={file} disabled={running||working}
        onOpen={()=>void viewFile(file)} onRemove={()=>setSelected(previous=>previous.filter(value=>value!==id))}/> : null;})}
    </div>}
    <textarea ref={textarea} aria-label="Message Mimo" value={draft} maxLength={12000} rows={1} disabled={working} placeholder="Ask anything" onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(!running)void send();}}} className="block max-h-[180px] min-h-12 w-full resize-none bg-transparent px-2 py-2 text-base leading-6 outline-none placeholder:text-muted-foreground disabled:opacity-50"/>
    <div className="flex items-center gap-1">
     <DropdownMenu><DropdownMenuTrigger asChild><button type="button" disabled={running||working} aria-label="Add attachments" title="Add attachments" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-background focus-visible:ring-2 disabled:opacity-40"><Plus className="h-5 w-5"/></button></DropdownMenuTrigger><DropdownMenuContent className="z-[1700]" align="start" side="top"><DropdownMenuItem onSelect={()=>fileInput.current?.click()}><FileText/>Upload files</DropdownMenuItem><DropdownMenuItem onSelect={()=>setLibrary(true)}><Library/>Add from Library</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
     <input ref={fileInput} type="file" accept={DOCUMENT_ACCEPT} multiple className="hidden" tabIndex={-1} onChange={e=>void safe(()=>upload(e.target.files))}/>
     <span className="min-w-0 flex-1 px-1 text-xs text-muted-foreground [overflow-wrap:anywhere]" role="status">{working||running?stage:embedded?"Temporary chat":workspace?"Workspace knowledge on":""}</span>
     {running?<button type="button" onClick={()=>void safe(stop)} aria-label="Stop response" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background focus-visible:ring-2"><Square className="h-4 w-4 fill-current"/></button>:<button type="submit" aria-label="Send message" disabled={working||(!draft.trim()&&!selected.length)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground focus-visible:ring-2 disabled:opacity-30"><ArrowUp className="h-5 w-5"/></button>}
    </div>
   </form><p className="pt-2 text-center text-[11px] leading-4 text-muted-foreground">Mimo can make mistakes. Check important information.</p>
  </div></div>
 </div>;
 return <Dialog open={history} onOpenChange={setHistory}>
  {expanded&&!fullPage?<Dialog open onOpenChange={setExpanded}><DialogContent className="inset-0 left-0 top-0 z-[1501] flex h-[100dvh] max-h-none w-screen max-w-none translate-x-0 translate-y-0 rounded-none p-0 sm:p-0 [&>button]:hidden" aria-describedby={undefined}><DialogTitle className="sr-only">Mimo expanded chat</DialogTitle>{ui}</DialogContent></Dialog>:ui}
  <DialogContent mobileFullscreen className="z-[1551] flex min-h-[min(22rem,calc(100dvh-2rem))] flex-col">
    <DialogTitle className="pr-12">Conversations</DialogTitle>
    <DialogDescription>Search, open or manage your saved chats.</DialogDescription>
    <SearchField value={query} placeholder="Search your chats" aria-label="Search your chats" maxLength={160} onChange={e=>{setQuery(e.target.value);setOffset(0);}} />
    <label className="my-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={archived} onChange={e=>{setArchived(e.target.checked);setOffset(0);}}/>Show archived chats</label>
    <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain border-y border-border py-2">{historyBusy?<p role="status" className="p-3 text-sm">Loading chats…</p>:chats.length?chats.map(item=><div key={item.id} className={"flex min-w-0 items-center rounded-xl "+(chat?.id===item.id?"bg-accent text-accent-foreground":"hover:bg-muted")}><button type="button" aria-current={chat?.id === item.id ? "true" : undefined} disabled={running||working} onClick={()=>void safe(()=>openChat(item.id))} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 text-left text-sm focus-visible:ring-2">{item.pinned&&<Pin className="h-3 w-3 shrink-0"/>}<span className="truncate">{item.title}</span></button>{menu(item)}</div>):<p className="p-3 text-sm text-muted-foreground">{query?"No matching chats.":"No saved chats yet."}</p>}</div>
    <div className="flex items-center justify-between pt-2"><Button variant="ghost" size="sm" disabled={!offset||historyBusy} onClick={()=>setOffset(Math.max(0,offset-50))}>Previous</Button><Button variant="ghost" size="sm" disabled={chats.length<50||historyBusy} onClick={()=>setOffset(offset+50)}>Next</Button></div>
  </DialogContent>
  {memory?.scope === scope && user && <MemoryDialog owner={user.uid} correction={memory.correction} onClose={() => setMemory(undefined)} />}
  <Dialog open={library} onOpenChange={setLibrary}><DialogContent className="z-[1601]"><DialogTitle>Add from Library</DialogTitle>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<DialogDescription>Choose a document your workspace permits you to read. Chat uploads stay private.</DialogDescription><SearchField aria-label="Search Library" placeholder="Search Library documents" value={libraryQuery} maxLength={160} onChange={e=>{setLibraryQuery(e.target.value);setLibraryPage(0);}} /><div className="max-h-[45dvh] space-y-1 overflow-y-auto">{libraryBusy?<p role="status">Loading…</p>:libraryRows.length?libraryRows.map(doc=><button type="button" key={doc.id} disabled={working} onClick={()=>void safe(()=>addLibrary(doc))} className="block min-h-11 w-full rounded-xl px-3 py-3 text-left text-sm hover:bg-muted focus-visible:ring-2 [overflow-wrap:anywhere]">{doc.filename}<span className="block text-xs text-muted-foreground">{doc.category}</span></button>):<p className="text-sm text-muted-foreground">No matching readable documents.</p>}</div><div className="flex justify-between"><Button variant="ghost" disabled={!libraryPage||libraryBusy} onClick={()=>setLibraryPage(libraryPage-1)}>Previous</Button><Button variant="ghost" disabled={(libraryPage+1)*20>=libraryCount||libraryBusy} onClick={()=>setLibraryPage(libraryPage+1)}>Next</Button></div></DialogContent></Dialog>
  <Dialog open={!!rename} onOpenChange={open=>{if(!open)setRename(null);}}><DialogContent className="z-[1601]"><DialogTitle>Rename chat</DialogTitle><DialogDescription>Choose a title for your private conversation.</DialogDescription><Input aria-label="Chat title" maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/><Button disabled={!title.trim()} onClick={()=>void safe(async()=>{await mutate(rename!,{action:"rename",title});setRename(null);})}>Save</Button></DialogContent></Dialog>
  <Dialog open={!!deleting} onOpenChange={open=>{if(!open)setDeleting(null);}}><DialogContent className="z-[1601]"><DialogTitle>Delete chat?</DialogTitle><DialogDescription>This permanently removes this conversation and its private uploads. Shared Library documents remain available.</DialogDescription><p className="text-sm [overflow-wrap:anywhere]">{deleting?.title}</p><div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={()=>setDeleting(null)}>Cancel</Button><Button variant="destructive" onClick={()=>void safe(async()=>{await chatApi("conversations/"+deleting!.id,"DELETE");setChats(previous=>previous.filter(c=>c.id!==deleting!.id));if(chat?.id===deleting!.id){setChat(null);activeChat.current=null;setFiles([]);setSelected([]);}setDeleting(null);})}>Delete</Button></div></DialogContent></Dialog>
  <Dialog open={!!preview} onOpenChange={open=>{if(!open)setPreview(null);}}><DialogContent className="z-[1601] max-w-3xl"><DialogTitle className="pr-12 [overflow-wrap:anywhere]">{preview?.filename}</DialogTitle><DialogDescription>{preview?.warning||"Attachment available to this private conversation."}</DialogDescription>{previewLoading===preview?.id?<p role="status" className="text-sm text-muted-foreground">Loading preview…</p>:preview?.markdown?<div className="max-h-[55dvh] overflow-y-auto"><ChatMarkdown text={preview.markdown}/></div>:<p className="text-sm text-muted-foreground">Open the original to view this file.</p>}<Button onClick={()=>void safe(()=>downloadChatFile(preview!))}><Download className="mr-2 h-4 w-4"/>Open original</Button></DialogContent></Dialog>
 </Dialog>;
}
