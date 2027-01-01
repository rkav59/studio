"use client";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/ui/status-badge";
import { RecordAction } from "@/components/ui/record-action";
import { useRef,useState } from "react";
import Link from "next/link";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { NativeField } from "@/components/ui/native-field";
import { Input } from "@/components/ui/input";
import { MimoDraftImport } from "@/components/ai-recommendations/mimo-draft-import";
import { mimoAuditFocus } from "@/lib/mimo-workflow-drafts";
import { Textarea } from "@/components/ui/textarea";
import { Card,CardContent,CardHeader,CardTitle } from "@/components/ui/card";
import { BackButton } from "@/components/ui/back-button";
import { ModuleSections } from "@/components/ui/module-sections";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { RecordDocument } from "@/components/records/record-document";
import { recordHref } from "@/lib/resource-links";
import { displayDate,listMembers,memberName,messageFor } from "@/lib/supabase/investigations";
import { attachCapaEvidence,capaEvents,capaEvidenceTypes,capaPath,capaStatuses,changeCapa,downloadCapaEvidence,getCapa,isCapaOverdue,listCapaEvidence,listCapaHistory,saveText,todayDate } from "@/lib/audit-capa";
import type { Member } from "@/lib/supabase/investigations";

function Field({label,name,value="",required=false,type="text",multiline=false,maxLength=12000}:{label:string;name:string;value?:string|null;required?:boolean;type?:string;multiline?:boolean;maxLength?:number}) {
 return <NativeField label={required ? label + " *" : label}>{multiline?<Textarea name={name} required={required} defaultValue={value||""} maxLength={maxLength} rows={4} className="text-base"/>:<Input name={name} type={type} required={required} defaultValue={value||""} maxLength={maxLength}/>}</NativeField>;
}
function Person({label,name,value,members}:{label:string;name:string;value:string|null;members:Member[]}) {
 return <NativeField label={label + " *"}><NativeSelect name={name} required defaultValue={value||""}><option value="">Choose a person</option>{members.map(m=><option key={m.id} value={m.id}>{m.display_name||m.email} · {m.role.replaceAll("_"," ")}</option>)}</NativeSelect></NativeField>;
}
const formPayload=(form:HTMLFormElement)=>Object.fromEntries(new FormData(form).entries()) as Record<string,string>;
export function CapaDetail({id}:{id:string}) {
 const {user,userProfile}=useAuth(),client=useQueryClient(),busy=useRef(false);
 const [pending,setPending]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const scope=[user?.uid,userProfile?.organizationId].join(":");
 const [suggestedAction, setSuggestedAction] = useState("");
 const enabled=!!user&&!!userProfile;
 const record=useQuery({queryKey:["auditCapas",scope,id],queryFn:()=>getCapa(id),refetchOnWindowFocus:false,refetchOnReconnect:false,enabled});
 const people=useQuery({queryKey:["capaMembers",scope],queryFn:()=>listMembers(userProfile!.organizationId!),enabled});
 const evidence=useQuery({queryKey:["auditCapas",scope,id,"evidence"],queryFn:()=>listCapaEvidence(id),enabled});
 const history=useQuery({queryKey:["auditCapas",scope,id,"history"],queryFn:()=>listCapaHistory(id),enabled});
 async function run(operation:()=>Promise<unknown>,form?:HTMLFormElement) {
  if(busy.current)return;
  busy.current=true;setPending(true);setError("");setNotice("");
  try {await operation();if(form)form.reset();if (form?.elements.namedItem("description") && form.dataset.mimoAction === "true") setSuggestedAction("");await Promise.all([client.invalidateQueries({queryKey:["auditCapas"]}),client.invalidateQueries({queryKey:["workspace-actions"]})]);setNotice("Saved successfully.");}
  catch(e){setError(messageFor(e));}
  finally{busy.current=false;setPending(false);}
 }
 const c=record.data,members=people.data||[];
 if(!enabled||record.isLoading)return <PageLoadingSkeleton/>;
 if(!c)return <div className="space-y-4"><BackButton href={capaPath} label="Back to CAPA register"/><p role="alert">{record.error?messageFor(record.error):"This CAPA is unavailable or you do not have access."}</p><Button variant="outline" onClick={()=>record.refetch()}>Retry</Button></div>;
 const manager=["admin","she_officer"].includes(userProfile!.role);
 const sole=members.filter(m=>m.role!=="visitor").length===1&&userProfile!.role==="admin"&&!people.isLoading&&!people.error;
 const editor=(manager||user!.uid===c.lead_id)&&(user!.uid!==c.reviewer_id||sole);
 const active=["open","in_progress"].includes(c.status);
 const reviewers=members.filter(m=>["admin","she_officer","authorizer"].includes(m.role));
 const leads=members.filter(m=>["admin","she_officer","she_rep"].includes(m.role));
 const owners=members.filter(m=>m.role!=="visitor");
 const change=(command:string,payload:Record<string,unknown>,form?:HTMLFormElement)=>run(()=>changeCapa(c,command,payload),form);
 const name=(uid:string|null)=>memberName(members,uid);
 const report={
  title:"CAPA-"+c.number+" · "+c.title,status:capaStatuses[c.status],auditName:c.source.auditName,auditId:c.audit_id,
  finding:c.source.finding.description,severity:c.severity,lead:name(c.lead_id),reviewer:name(c.reviewer_id),
  containment:c.containment,rootCause:c.root_cause,causeMethod:c.cause_method,effectivenessPlan:c.effectiveness_plan,verificationDue:c.verification_due,closureDate:c.closed_at,
  actions:c.audit_capa_actions.map(a=>({kind:a.kind,description:a.description,owner:name(a.assignee_id),dueDate:a.due_date,completedAt:a.completed_at,completionNotes:a.completion_notes})),
  evidence:(evidence.data||[]).map(e=>({name:e.name,notes:e.notes,uploadedBy:name(e.uploaded_by),uploadedDate:e.created_at})),
  history:(history.data||[]).map(h=>({event:capaEvents[h.event]||h.event,actor:name(h.actor_id),date:h.created_at,note:h.note,details:h.detail}))
 };
 function downloadReport() {
  const label=(key:string)=>key.replaceAll("_"," ").replace(/([A-Z])/g," $1");
  function render(value:unknown,level=2):string {
   if(Array.isArray(value))return value.map((v,i)=>"### Entry "+(i+1)+"\n\n"+render(v,level+1)).join("\n\n")||"None recorded";
   if(value&&typeof value==="object")return Object.entries(value).map(([key,v])=>"#".repeat(Math.min(level,6))+" "+label(key)+"\n\n"+render(v,level+1)).join("\n\n");
   return String(value??"Not provided");
  }
  const sections=render(report);
  saveText("SHEiQpro-CAPA-"+c!.number+".md","# SHEiQpro audit CAPA report\n\n"+sections+"\n","text/markdown");
 }
 return <div className="min-w-0 space-y-6">
  <div className="print-hide space-y-6">
  <BackButton href={capaPath} label="Back to CAPA register"/>
  <header className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="text-sm text-muted-foreground tabular-nums">CAPA-{c.number} · {c.severity}</p><h1 className="break-words">{c.title}</h1><p className="flex flex-wrap gap-2"><StatusBadge>{capaStatuses[c.status]}</StatusBadge>{isCapaOverdue(c) && <StatusBadge>Overdue</StatusBadge>}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={downloadReport} disabled={!!people.error||people.isLoading||!!history.error||!!evidence.error||history.isLoading||evidence.isLoading}>Download report</Button><Button variant="outline" onClick={()=>window.print()} disabled={!!people.error||people.isLoading||!!history.error||!!evidence.error||history.isLoading||evidence.isLoading}>Print / save PDF</Button></div></header>
  <div aria-live="polite">{notice&&<p role="status">{notice}</p>}{error&&<div role="alert" className="space-y-2"><p className="text-destructive">{error}</p><p className="text-sm">Your unsaved inputs are retained. If the record changed elsewhere, copy your draft before reloading the saved version.</p><Button variant="outline" onClick={()=>window.location.reload()}>Reload saved version</Button></div>}</div>
  {record.error&&<p role="alert" className="text-destructive">The saved CAPA could not be refreshed: {messageFor(record.error)}. Your current draft is retained.</p>}
  {(people.error||history.error||evidence.error)&&<div role="alert" className="space-y-2"><p className="text-destructive">Some CAPA details could not load: {messageFor(people.error||history.error||evidence.error)}</p><Button variant="outline" onClick={()=>{void people.refetch();void evidence.refetch();void history.refetch();}}>Retry details</Button></div>}
  <ModuleSections title="CAPA sections" groups={[
    { title: "Plan and act", links: [
      { label: "Source finding", href: "#capa-source" },
      { label: "Plan", href: "#capa-plan" },
      { label: "Actions", href: "#capa-actions" },
      { label: "Evidence", href: "#capa-evidence" },
    ] },
    { title: "Verify and close", links: [
      { label: "Effectiveness review", href: "#capa-review" },
      { label: "Decision history", href: "#capa-history" },
    ] },
  ]} />
  <Card id="capa-source" className="scroll-mt-24"><CardHeader><CardTitle role="heading" aria-level={2}>Source audit finding</CardTitle></CardHeader><CardContent className="space-y-3"><p className="font-medium">{c.source.auditName}</p><p className="whitespace-pre-wrap break-words">{c.source.finding.description}</p><p className="text-sm text-muted-foreground">Original audit date: {displayDate(c.source.auditDate)} · Finding reference: {c.finding_id}</p>
   {c.source.finding.correctiveActionsProposed&&<p className="whitespace-pre-wrap"><strong>Originally proposed correction:</strong> {c.source.finding.correctiveActionsProposed}</p>}
   {c.source.finding.preventiveActionsProposed&&<p className="whitespace-pre-wrap"><strong>Originally proposed prevention:</strong> {c.source.finding.preventiveActionsProposed}</p>}
   <Link className="ui-text-link" href={recordHref("sheqAudits",c.audit_id,{section:"nonConformances",itemId:c.finding_id})}>Open source finding</Link>
   <p className="text-sm text-muted-foreground">The source snapshot is retained even if the original audit changes. Legacy audit action status is separate from CAPA verification.</p>
  </CardContent></Card>
  <Card id="capa-plan" className="scroll-mt-24"><CardHeader><CardTitle role="heading" aria-level={2}>Containment, root cause and effectiveness plan</CardTitle></CardHeader><CardContent>
   {editor&&active?<form onSubmit={e=>{e.preventDefault();change("plan",formPayload(e.currentTarget));}}><fieldset disabled={pending||!!people.error||people.isLoading} className="min-w-0 space-y-4">
    <Field label="CAPA title" name="title" value={c.title} required maxLength={180}/>
    <div className="grid gap-4 sm:grid-cols-2"><Person label="CAPA lead" name="lead_id" value={c.lead_id} members={manager?leads:leads.filter(m=>m.id===c.lead_id)}/><Person label="Effectiveness reviewer" name="reviewer_id" value={c.reviewer_id} members={reviewers}/></div>
    <p className="text-sm text-muted-foreground">Select a reviewer who did not create, lead or implement this CAPA. Sole-member administrators may record a justified self-review at closure.</p>
    <Field label="Immediate correction / containment" name="containment" value={c.containment} multiline required/>
    <label className="block space-y-2"><span>Root cause method</span><NativeSelect name="cause_method" defaultValue={c.cause_method}>{["5 Whys","Fishbone","Other"].map(m=><option key={m}>{m}</option>)}</NativeSelect></label>
    <Field label="Root cause analysis and supporting facts" name="root_cause" value={c.root_cause} required multiline/>
    <Field label="Effectiveness criteria and verification method" name="effectiveness_plan" value={c.effectiveness_plan} required multiline/>
    <Field label="Planned effectiveness review date" name="verification_due" value={c.verification_due} type="date" required/>
    <div className="form-actions"><Button type="submit" loading={pending} disabled={pending}>Save CAPA plan</Button></div>
   </fieldset></form>:<dl className="space-y-4">{[["Lead",name(c.lead_id)],["Reviewer",name(c.reviewer_id)],["Containment",c.containment],["Root cause method",c.cause_method],["Root cause",c.root_cause],["Effectiveness criteria",c.effectiveness_plan],["Review date",displayDate(c.verification_due)]].map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words">{value||"Not provided"}</dd></div>)}</dl>}
  </CardContent></Card>
  <Card id="capa-actions" className="scroll-mt-24"><CardHeader><CardTitle role="heading" aria-level={2}>Corrective and preventive actions</CardTitle><p className="text-sm text-muted-foreground">Action completion records implementation. CAPA closure requires a separate effectiveness review.</p></CardHeader><CardContent className="space-y-5">
   {!c.audit_capa_actions.length&&<p className="text-muted-foreground">No actions have been added.</p>}
   <ul className="space-y-4">{c.audit_capa_actions.map(a=><li key={a.id} id={"capa-action-"+a.id} className="min-w-0 space-y-3 rounded-lg bg-muted p-4">
    <h3 className="font-semibold capitalize">{a.kind} action</h3><p className="whitespace-pre-wrap break-words">{a.description}</p>
    <p className="text-sm">{name(a.assignee_id)} · Due {displayDate(a.due_date)} · {a.completed_at?"Completed":a.due_date<todayDate()?"Overdue":"Open"}</p>
    {a.completed_at&&<p className="whitespace-pre-wrap text-sm">Completed {displayDate(a.completed_at)}: {a.completion_notes}</p>}
    {active&&(editor||user!.uid===a.assignee_id)&&<form onSubmit={e=>{e.preventDefault();change(a.completed_at?"reopen_action":"complete_action",{id:a.id,...formPayload(e.currentTarget)},e.currentTarget);}}><fieldset disabled={pending} className="min-w-0 space-y-3"><Field label={a.completed_at?"Reason for reopening":"What was done and how is completion evidenced?"} name="note" required maxLength={4000} multiline/><div className="form-actions"><Button type="submit" variant="outline" disabled={pending}>{a.completed_at?"Reopen action":"Mark implemented"}</Button></div></fieldset></form>}
    {editor&&active&&!a.completed_at&&<details><summary className="min-h-11 cursor-pointer py-3 font-medium">Edit or remove action</summary><form onSubmit={e=>{e.preventDefault();change("edit_action",{id:a.id,...formPayload(e.currentTarget)});}}><fieldset disabled={pending||!!people.error} className="min-w-0 space-y-3"><Field label="Action description" name="description" value={a.description} multiline required maxLength={4000}/><label className="block space-y-2"><span>Action type</span><NativeSelect name="kind" defaultValue={a.kind}><option value="corrective">Corrective</option><option value="preventive">Preventive</option></NativeSelect></label><Person name="assignee_id" label="Action owner" value={a.assignee_id} members={owners}/><Field name="due_date" label="Due date" value={a.due_date} required type="date"/><div className="form-actions"><Button type="submit" variant="outline" disabled={pending}>Save action</Button></div></fieldset></form>
     <form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();change("remove_action",{id:a.id,...formPayload(e.currentTarget)});}}><Field label="Reason for removing action" name="note" required maxLength={4000}/><div className="form-actions"><Button type="submit" variant="outline" disabled={pending}>Remove incomplete action</Button></div></form>
    </details>}
   </li>)}</ul>
   {editor&&active&&<details open={!c.audit_capa_actions.length}><summary className="min-h-11 cursor-pointer py-3 font-medium">Add an action</summary><form data-mimo-action="true" onSubmit={e=>{e.preventDefault();change("add_action",formPayload(e.currentTarget),e.currentTarget);}}><fieldset disabled={pending||!!people.error||people.isLoading} className="min-w-0 space-y-4"><label className="block space-y-2"><span>Action type</span><NativeSelect name="kind"><option value="corrective">Corrective — remove the cause</option><option value="preventive">Preventive — prevent recurrence elsewhere</option></NativeSelect></label><MimoDraftImport kind="audit" targetId={c.audit_id} onUse={draft => {
    const focus = mimoAuditFocus(draft).trim();
    if (!focus) return "This audit draft has no recommended focus areas to import.";
    if (focus.length > 4000) return "The suggestions exceed the action field limit. Download the draft and paste the relevant recommendation.";
    if (suggestedAction.trim()) return "The action already has text. Keep it or clear the field before importing the draft.";
    setSuggestedAction(focus);
   }}/>
   <NativeField label="Specific action and deliverable *"><Textarea name="description" value={suggestedAction} onChange={event => setSuggestedAction(event.target.value)} required maxLength={4000} rows={4}/></NativeField><div className="grid gap-4 sm:grid-cols-2"><Person label="Action owner" name="assignee_id" value={c.lead_id} members={owners}/><Field label="Due date" name="due_date" type="date" required/></div><div className="form-actions"><Button type="submit" disabled={pending}>Add action</Button></div></fieldset></form></details>}
  </CardContent></Card>
  <Card id="capa-evidence" className="scroll-mt-24"><CardHeader><CardTitle role="heading" aria-level={2}>Objective evidence</CardTitle></CardHeader><CardContent className="space-y-4">
   <p className="text-sm text-muted-foreground">Private PDF, JPEG, PNG, WebP or text files, up to 10 MB. Registered evidence is retained with its upload history.</p>
   {evidence.isLoading?<p role="status">Loading evidence…</p>:<ul className="space-y-3">{evidence.data?.map(f=><li key={f.id} className="space-y-2"><p className="break-words font-medium">{f.name}</p><p className="text-sm">{name(f.uploaded_by)} · {displayDate(f.created_at)}</p><p className="whitespace-pre-wrap break-words">{f.notes}</p><RecordAction action="download" label={"Download evidence "+f.name} disabled={pending} onClick={()=>run(()=>downloadCapaEvidence(f))} /></li>)}</ul>}
   {!evidence.isLoading&&!evidence.error&&!evidence.data?.length&&<p>No evidence attached.</p>}
   {["open","in_progress","verification"].includes(c.status)&&(editor||user!.uid===c.reviewer_id||c.audit_capa_actions.some(a=>a.assignee_id===user!.uid))&&<form onSubmit={e=>{e.preventDefault();const form=e.currentTarget,data=new FormData(form),file=data.get("file");if(file instanceof File)void run(()=>attachCapaEvidence(c,user!.uid,file,String(data.get("note")||"")),form);}}><fieldset disabled={pending} className="min-w-0 space-y-3"><label className="block space-y-2"><span>Evidence file *</span><Input name="file" type="file" required accept={capaEvidenceTypes.join(",")} className="h-auto min-h-12 max-w-full"/></label><Field label="What does this evidence demonstrate?" name="note" multiline maxLength={4000}/><div className="form-actions"><Button type="submit" loading={pending} disabled={pending}>Attach evidence</Button></div></fieldset></form>}
  </CardContent></Card>
  <Card id="capa-review" className="scroll-mt-24"><CardHeader><CardTitle role="heading" aria-level={2}>Effectiveness review and closure</CardTitle></CardHeader><CardContent className="space-y-4">
   <p>Planned review: {displayDate(c.verification_due)} · Reviewer: {name(c.reviewer_id)}</p>
   {active&&editor&&<><p className="text-sm text-muted-foreground">Save the plan, implement every action, and attach evidence before requesting verification.</p><Button disabled={pending} onClick={()=>change("submit",{})}>Request effectiveness verification</Button></>}
   {c.status==="verification"&&user!.uid===c.reviewer_id&&<form onSubmit={e=>{e.preventDefault();change("close",formPayload(e.currentTarget),e.currentTarget);}}><fieldset disabled={pending} className="min-w-0 space-y-4">
    <Field label="Effectiveness assessment: evidence reviewed, results against criteria and recurrence checks" name="note" multiline required maxLength={4000}/>
    {sole&&<Field label="Sole-member self-review justification (at least 20 characters)" name="self_review_reason" multiline required maxLength={4000}/>}
    <div className="form-actions"><Button type="submit" disabled={pending}>Verify effective and close</Button><Button type="button" variant="outline" disabled={pending} onClick={e=>{const form=e.currentTarget.closest("form")!;if(form.reportValidity())change("return",formPayload(form),form);}}>Return for further action</Button></div>
   </fieldset></form>}
   {c.status==="verification"&&editor&&<form onSubmit={e=>{e.preventDefault();change("withdraw",formPayload(e.currentTarget),e.currentTarget);}}><fieldset disabled={pending} className="space-y-3"><Field label="Reason for withdrawing verification" name="note" multiline required maxLength={4000}/><div className="form-actions"><Button type="submit" variant="outline" disabled={pending}>Withdraw verification request</Button></div></fieldset></form>}
   {c.status==="verification"&&user!.uid!==c.reviewer_id&&<p className="text-muted-foreground">Awaiting the assigned reviewer. The action plan is locked during review.</p>}
   {(manager||user!.uid===c.reviewer_id)&&<form onSubmit={e=>{e.preventDefault();change(["closed","cancelled"].includes(c.status)?"reopen":"cancel",formPayload(e.currentTarget),e.currentTarget);}}><fieldset disabled={pending} className="min-w-0 space-y-3"><Field label={["closed","cancelled"].includes(c.status)?"Reason for reopening the CAPA":"Reason for cancelling this CAPA"} name="note" multiline required maxLength={4000}/>{(["closed","cancelled"].includes(c.status)||manager)&&<div className="form-actions"><Button variant="outline" type="submit" disabled={pending}>{["closed","cancelled"].includes(c.status)?"Reopen CAPA":"Cancel CAPA"}</Button></div>}</fieldset></form>}
  </CardContent></Card>
  <Card id="capa-history" className="scroll-mt-24"><CardHeader><CardTitle role="heading" aria-level={2}>Activity and decision history</CardTitle></CardHeader><CardContent className="space-y-4">
   <form onSubmit={e=>{e.preventDefault();change("comment",formPayload(e.currentTarget),e.currentTarget);}}><fieldset disabled={pending} className="min-w-0 space-y-3"><Field label="Add a progress note or discussion comment" name="note" multiline required maxLength={4000}/><div className="form-actions"><Button type="submit" variant="outline" disabled={pending}>Add comment</Button></div></fieldset></form>
   {history.isLoading?<p role="status">Loading history…</p>:<ol className="space-y-4">{history.data?.map(h=><li key={h.id} className="space-y-1 border-l-2 border-border pl-4"><p className="font-medium">{capaEvents[h.event]||h.event}</p><p className="text-sm text-muted-foreground">{name(h.actor_id)} · {displayDate(h.created_at)}</p><p className="whitespace-pre-wrap break-words">{h.note}</p>{Object.keys(h.detail||{}).length>0&&<details><summary className="min-h-11 cursor-pointer py-3 text-sm">Recorded changes</summary><dl className="space-y-2 text-sm">{Object.entries(h.detail).filter(([,v])=>v!==null).map(([k,v])=><div key={k}><dt className="font-medium">{k.replaceAll("_"," ")}</dt><dd className="whitespace-pre-wrap break-words">{String(v)}</dd></div>)}</dl></details>}</li>)}</ol>}
  </CardContent></Card>
  </div>
  <div className="hidden print:block"><RecordDocument category="auditCapas" id={"CAPA-"+c.number} data={report}/></div>
 </div>;
}

