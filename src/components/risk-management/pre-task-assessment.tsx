"use client";
import { useOperationalDraft } from "@/hooks/use-operational-form";
import { FormDraftNotice } from "@/components/ui/form-draft-notice";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { RecordName } from "@/components/ui/record-name";
import { StatusBadge } from "@/components/ui/status-badge";
import { SearchField } from "@/components/ui/search-field";
import { RecordAction } from "@/components/ui/record-action";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/ui/back-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeading } from "@/components/ui/page-heading";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { RecordDocument } from "@/components/records/record-document";
import { preTaskDocument, preTaskStatusLabels, validatePreTask, type PreTask, type PreTaskInput, type PreTaskStatus } from "@/lib/pre-task";
const route="/risk-management/pre-task";
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const canPrepare=(role?:string)=>["admin","she_officer","she_rep","authorizer"].includes(role??"");
function errorMessage(error:unknown) {
 if(error&&typeof error==="object"&&"message" in error&&typeof error.message==="string")return error.message;
 return "The assessment could not be saved. Check your connection and try again.";
}
const showTime=(value:string|null)=>value?new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value)):"Not recorded";
function useAssessment(id:string) {
 const {user,userProfile}=useAuth();
 return useQuery({queryKey:["pre-task",user?.uid,userProfile?.organizationId,id],enabled:!!user&&!!userProfile&&uuid.test(id),
  queryFn:async()=>{const result=await getSupabase().from("pre_task_risk_assessments").select("*").eq("id",id).maybeSingle();if(result.error)throw result.error;return result.data as PreTask|null;}});
}
export function PreTaskRegister() {
 const {user,userProfile}=useAuth();
 const [search,setSearch]=useRegisterValue("risk-management/pre-task-assessment:search", ""),[term,setTerm]=useState(() => search.trim().slice(0,200)),[status,setStatus]=useRegisterValue("risk-management/pre-task-assessment:status", ""),[from,setFrom]=useRegisterValue("risk-management/pre-task-assessment:from", ""),[to,setTo]=useRegisterValue("risk-management/pre-task-assessment:to", ""),[page,setPage]=useRegisterValue("risk-management/pre-task-assessment:page", 0);
 useEffect(()=>{const timer=setTimeout(()=>{setTerm(search.trim().slice(0,200));},250);return()=>clearTimeout(timer);},[search]);
 const query=useQuery({queryKey:["pre-task",user?.uid,userProfile?.organizationId,"list",term,status,from,to,page],enabled:!!user&&!!userProfile,
  queryFn:async()=>{const result=await getSupabase().rpc("search_pre_task_assessments",{search_term:term,status_filter:status,from_date:from||null,to_date:to||null,page_offset:page*50});if(result.error)throw result.error;return result.data as PreTask[];}});
 return <section className="pre-task-view space-y-6">
  <BackButton href="/risk-management" label="Back to Risk Management" />
  <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 space-y-2"><PageHeading>Pre-task Risk Assessment</PageHeading>
   <p className="max-w-3xl text-muted-foreground">Assess the task, verify controls, authorize work and record the team’s attendance. Records are saved online in your workspace.</p></div>
   {canPrepare(userProfile?.role)&&<Button asChild className="w-full sm:w-auto"><Link href={route+"/new"}>Create pre-task assessment</Link></Button>}
  </div>
  <Card><CardHeader><h2 className="type-title">Pre-task register</h2><CardDescription>Search task descriptions, people, hazards, permit numbers, job cards or PTA references.</CardDescription></CardHeader>
   <CardContent className="space-y-5"><div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <div className="min-w-0 space-y-2"><Label htmlFor="pre-task-search">Search assessments</Label><SearchField id="pre-task-search" placeholder="Search task, person, permit or PTA reference" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} /></div>
    <div className="space-y-2"><Label htmlFor="pre-task-status">Status</Label><NativeSelect id="pre-task-status" value={status} onChange={e=>{setStatus(e.target.value);setPage(0);}}><option value="">All statuses</option>{Object.entries(preTaskStatusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</NativeSelect></div>
    <div className="min-w-0 space-y-2"><Label htmlFor="pre-task-from">From task date (UTC)</Label><Input id="pre-task-from" type="date" value={from} onChange={e=>{setFrom(e.target.value);setPage(0);}} /></div>
    <div className="min-w-0 space-y-2"><Label htmlFor="pre-task-to">To task date (UTC)</Label><Input id="pre-task-to" type="date" min={from||undefined} value={to} onChange={e=>{setTo(e.target.value);setPage(0);}} /></div>
   </div>
   {query.isPending?<PageLoadingSkeleton/>:query.isError?<div role="alert" className="space-y-3"><p>{errorMessage(query.error)}</p><Button variant="outline" onClick={()=>void query.refetch()}>Retry register</Button></div>:
   !query.data?.length?<p role="status">{search||status||from||to?"No assessments match these filters.":"No pre-task assessments have been created yet."}</p>:
   <ul className="divide-y divide-border">{query.data.slice(0,50).map(record=><li key={record.id} className="flex min-w-0 flex-wrap items-center justify-between gap-4 py-5">
    <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]"><p className="text-sm font-semibold text-primary"><span className="tabular-nums">PTA-{record.number}</span> · <StatusBadge>{preTaskStatusLabels[record.status]}</StatusBadge></p><h2 className="font-semibold"><RecordName href={route + "/" + record.id}>{record.task_description || `PTA-${record.number}`}</RecordName></h2>
     <p className="text-sm text-muted-foreground tabular-nums">{showTime(record.task_at)} · Responsible: {record.responsible_name}</p></div>
   </li>)}</ul>}
   {(page>0||(query.data?.length??0)>50)&&<div className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={page===0||query.isFetching} onClick={()=>setPage(p=>p-1)}>Previous page</Button><span>Page {page+1}</span><Button variant="outline" disabled={(query.data?.length??0)<=50||query.isFetching} onClick={()=>setPage(p=>p+1)}>Next page</Button></div>}
   </CardContent></Card>
 </section>;
}
export function PreTaskDetail({id}:{id:string}) {
 const {user,userProfile}=useAuth();const client=useQueryClient();const query=useAssessment(id);
 const [action,setAction]=useState(""),[note,setNote]=useState("");const pending=useRef(false);
 const mutation=useMutation({mutationFn:async(input:{action:string;member?:string})=>{
  if(!query.data)throw new Error("Assessment unavailable.");
  const result=await getSupabase().rpc("pre_task_action",{assessment_id:id,expected_version:query.data.version,action:input.action,team_member_id:input.member??null,comment:note});
  if(result.error)throw result.error;
 },onSuccess:async()=>{setAction("");setNote("");await client.invalidateQueries({queryKey:["pre-task",user?.uid]});},
 onSettled:()=>{pending.current=false;}});
 const record=query.data;
 const manager=!!record&&(record.creator_id===user?.uid||record.supervisor_id===user?.uid||["admin","she_officer"].includes(userProfile?.role??""));
 const authorizer=["admin","she_officer"].includes(userProfile?.role??"");
 function run(selected:string,member?:string){if(pending.current)return;pending.current=true;mutation.mutate({action:selected,member});}
 if(!uuid.test(id)||query.isSuccess&&!record)return <section className="space-y-5"><BackButton href={route} label="Back to pre-task assessments"/><PageHeading>Assessment unavailable</PageHeading><p>The record does not exist or is outside your permitted workspace.</p></section>;
 return <section className="pre-task-view space-y-6"><BackButton href={route} label="Back to pre-task assessments"/>
  {query.isPending?<PageLoadingSkeleton/>:query.isError?<div role="alert"><p>{errorMessage(query.error)}</p><Button variant="outline" onClick={()=>void query.refetch()}>Retry assessment</Button></div>:record&&<>
  <div className="flex flex-wrap items-start justify-between gap-4"><PageHeading className="tabular-nums">PTA-{record.number}</PageHeading><Button type="button" variant="outline" onClick={()=>window.print()}>Print assessment</Button></div>
  <Card className="print-hide"><CardHeader><h2 className="type-title">Review and authorization</h2><CardDescription>{preTaskStatusLabels[record.status]}. Verification and authorization are recorded against signed-in accounts.</CardDescription></CardHeader>
   <CardContent className="space-y-4"><dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">Supervisor</dt><dd>{record.supervisor_name}</dd></div><div><dt className="text-sm text-muted-foreground">Supervisor verified</dt><dd>{record.supervisor_verified_at?record.supervisor_verified_name+" · "+showTime(record.supervisor_verified_at):"Pending"}</dd></div>
   <div><dt className="text-sm text-muted-foreground">SHE / admin authorization</dt><dd>{record.authorized_at?record.authorized_name+" · "+showTime(record.authorized_at):"Pending"}</dd></div></dl>
   <div className="flex flex-wrap gap-3">
    {(record.creator_id===user?.uid||authorizer)&&["draft","awaiting_verification"].includes(record.status)&&<Button variant="outline" asChild><Link href={route+"/"+id+"/edit"}>Edit assessment</Link></Button>}
    {manager&&record.status==="draft"&&<Button disabled={mutation.isPending} onClick={()=>run("submit")}>Submit for supervisor verification</Button>}
    {record.supervisor_id===user?.uid&&record.status==="awaiting_verification"&&<Button disabled={mutation.isPending} onClick={()=>setAction("verify")}>Verify as supervisor</Button>}
    {authorizer&&record.status==="verified"&&<Button disabled={mutation.isPending} onClick={()=>setAction("authorize")}>Authorize task</Button>}
    {manager&&["awaiting_verification","verified","authorized"].includes(record.status)&&(record.status!=="authorized"||authorizer)&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>setAction("revise")}>Reopen for revision</Button>}
    {manager&&!["completed","cancelled"].includes(record.status)&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>setAction("cancel")}>Cancel assessment</Button>}
   </div>
   {action&&<div className="space-y-3 rounded-xl bg-muted p-4"><p className="font-medium">{action==="authorize"?"Confirm the supervisor-verified assessment is authorized for this task.":action==="verify"?"Confirm you have reviewed the hazards, risks, control measures, team and task references.":action==="cancel"?"Cancel this assessment?":"Returning to draft clears verification and authorization. Reverification will be required."}</p>
    <Label htmlFor="pre-task-action-note">{["revise","cancel"].includes(action)?"Reason (required)":"Review note (optional)"}</Label><Textarea id="pre-task-action-note" maxLength={2000} value={note} onChange={e=>setNote(e.target.value)} />
    <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={mutation.isPending} onClick={()=>{setAction("");setNote("");}}>Keep current status</Button><Button disabled={mutation.isPending||(["revise","cancel"].includes(action)&&!note.trim())} loading={mutation.isPending} onClick={()=>run(action)}>Confirm {action==="authorize"?"authorization":action==="verify"?"verification":action==="cancel"?"cancellation":"return to draft"}</Button></div>
   </div>}
   {mutation.isError&&<p role="alert" className="text-destructive">{errorMessage(mutation.error)} Refresh the assessment if another person changed it.</p>}
   </CardContent></Card>
  <Card className="print-hide"><CardHeader><h2 className="type-title">Team sign-in and sign-out</h2><CardDescription>Attendance is recorded by the preparer, supervisor, SHE officer or admin. Times use the server clock; the recorder is retained. Work attendance requires current authorization.</CardDescription></CardHeader>
   <CardContent><ul className="divide-y divide-border">{record.team.map(member=><li key={member.id} className="min-w-0 space-y-3 py-4">
    <h3 className="font-semibold [overflow-wrap:anywhere]">{member.name}</h3><div className="grid gap-3 text-sm sm:grid-cols-2"><p>Sign in: {showTime(member.signInAt)}{member.signInRecordedBy&&<span className="block text-muted-foreground">Recorded by {member.signInRecordedBy}</span>}</p><p>Sign out: {showTime(member.signOutAt)}{member.signOutRecordedBy&&<span className="block text-muted-foreground">Recorded by {member.signOutRecordedBy}</span>}</p></div>
    {manager&&["authorized","in_progress"].includes(record.status)&&<div className="flex flex-wrap gap-3">
     {!member.signInAt&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>run("sign_in",member.id)}>Record sign-in for {member.name}</Button>}
     {member.signInAt&&!member.signOutAt&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>run("sign_out",member.id)}>Record sign-out for {member.name}</Button>}
    </div>}
   </li>)}</ul></CardContent></Card>
  <RecordDocument category="pre_task_risk_assessments" id={"PTA-"+record.number} data={preTaskDocument(record)} />
  </>}
 </section>;
}
type Person={id:string;name:string};
type Draft={date:string;time:string;taskDescription:string;responsibleName:string;supervisorId:string;permitRequired:boolean;permitNumber:string;jobCardDone:boolean;jobCardNumber:string;hazards:{key:string;hazard:string;risk:string;controls:string}[];team:{key:string;name:string}[]};
export function PreTaskEditor({id}:{id?:string}) {
 const query=useAssessment(id??"");const {userProfile}=useAuth();
 if(!canPrepare(userProfile?.role))return <section className="space-y-5"><BackButton href={route} label="Back to pre-task assessments"/><PageHeading>Pre-task Risk Assessment</PageHeading><p>Your role cannot prepare assessments.</p></section>;
 if(id&&(query.isPending||query.isError||!query.data))return <section className="space-y-4"><BackButton href={route} label="Back to pre-task assessments"/>{query.isPending?<PageLoadingSkeleton/>:<p role="alert">{query.isError?errorMessage(query.error):"Assessment unavailable."}</p>}</section>;
 return <EditorForm key={query.data?.version??"new"} record={id?query.data!:undefined}/>;
}
function EditorForm({record}:{record?:PreTask}) {
 const {user,userProfile}=useAuth();const router=useRouter();const client=useQueryClient();
 const newId=useRef(record?.id??crypto.randomUUID());const inflight=useRef(false);
 const localParts=(iso:string)=>{const d=new Date(iso);const pad=(n:number)=>String(n).padStart(2,"0");return{date:d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()),time:pad(d.getHours())+":"+pad(d.getMinutes())};};
 const [draft,setDraft]=useState<Draft>(()=>({...(record?localParts(record.task_at):{date:"",time:""}),taskDescription:record?.task_description??"",responsibleName:record?.responsible_name??"",supervisorId:record?.supervisor_id??"",
  permitRequired:record?.permit_required??false,permitNumber:record?.permit_number??"",jobCardDone:record?.job_card_done??false,jobCardNumber:record?.job_card_number??"",
  hazards:(record?.hazards??[{hazard:"",risk:"",controls:""}]).map(h=>({...h,key:crypto.randomUUID()})),team:(record?.team??[{name:""}]).map(t=>({name:t.name,key:crypto.randomUUID()}))}));
 const [problem,setProblem]=useState("");
 const formDraft = useOperationalDraft<Draft>(record ? undefined : "pre-task-assessment");
 useEffect(()=>{if(!record)setDraft(d=>({...d,...(!d.date?localParts(new Date().toISOString()):{}),responsibleName:d.responsibleName||userProfile?.displayName||""}));},[record,userProfile?.displayName]);
 const people=useQuery({queryKey:["pre-task-people",user?.uid,userProfile?.organizationId],queryFn:async()=>{const r=await getSupabase().rpc("pre_task_people");if(r.error)throw r.error;return r.data as Person[];}});
 const save=useMutation({mutationFn:async(input:PreTaskInput)=>{const r=await getSupabase().rpc("save_pre_task_assessment",{assessment_id:newId.current,expected_version:record?.version??null,input});if(r.error)throw r.error;return r.data as string;},
  onSuccess:async saved=>{formDraft.clear();await client.invalidateQueries({queryKey:["pre-task",user?.uid]});router.push(route+"/"+saved);},onSettled:()=>{inflight.current=false;}});
 const dirty=useRef(false);
 const change=(patch:Partial<Draft>)=>{
  dirty.current=true;
  const next={...draft,...patch};
  setDraft(next);
  formDraft.save(next);
 };
 useEffect(()=>{const guard=(event:BeforeUnloadEvent)=>{if(!dirty.current||save.isSuccess||(!record&&formDraft.state==="saved"))return;event.preventDefault();};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[save.isSuccess,record,formDraft.state]);
 function submit(event:FormEvent){event.preventDefault();if(inflight.current||formDraft.state==="recoverable")return;const date=new Date(draft.date+"T"+draft.time);const input:PreTaskInput={taskAt:Number.isFinite(date.getTime())?date.toISOString():"",taskDescription:draft.taskDescription,responsibleName:draft.responsibleName,supervisorId:draft.supervisorId,hazards:draft.hazards.map(({hazard,risk,controls})=>({hazard,risk,controls})),team:draft.team.map(({name})=>({name})),permitRequired:draft.permitRequired,permitNumber:draft.permitNumber,jobCardDone:draft.jobCardDone,jobCardNumber:draft.jobCardNumber};const issue=validatePreTask(input);if(issue){setProblem(issue);return;}if(localParts(input.taskAt).date!==draft.date||localParts(input.taskAt).time!==draft.time){setProblem("Enter a valid local date and time.");return;}setProblem("");inflight.current=true;save.mutate(input);}
 const canEdit=!record||(record.creator_id===user?.uid||["admin","she_officer"].includes(userProfile?.role??""))&&["draft","awaiting_verification"].includes(record.status);
 return <section className="pre-task-view space-y-6"><BackButton href={record?route+"/"+record.id:route} label={record?"Back to assessment":"Back to pre-task assessments"}/>
  <PageHeading>{record?"Edit PTA-"+record.number:"Pre-task Risk Assessment"}</PageHeading>
  {!canEdit?<p role="alert">This assessment cannot be edited. Return to its details to review the current status.</p>:<form className="space-y-6" onSubmit={submit}>
   <FormDraftNotice state={formDraft.state} onRestore={()=>{
    if(dirty.current&&!window.confirm("Replace your current edits with the saved draft?"))return;
    const saved=formDraft.take();
    if(saved){setDraft(saved);dirty.current=true;}
   }} onDiscard={()=>{formDraft.clear();if(dirty.current)formDraft.save(draft);}} />
   <fieldset disabled={save.isPending} className="min-w-0 space-y-6">
    <section className="min-w-0 space-y-4 border-t border-border pt-5"><h2 className="type-title">Task details</h2><div className="space-y-5">
     <div className="grid min-w-0 gap-4 sm:grid-cols-2"><div className="min-w-0 space-y-2"><Label htmlFor="pta-date">Date</Label><Input id="pta-date" type="date" required value={draft.date} onChange={e=>change({date:e.target.value})}/></div><div className="min-w-0 space-y-2"><Label htmlFor="pta-time">Time</Label><Input id="pta-time" type="time" required value={draft.time} onChange={e=>change({time:e.target.value})}/></div></div>
     <p className="text-sm text-muted-foreground">Task date and time use your device’s time zone. Stored timestamps are retained in UTC.</p>
     <div className="space-y-2"><Label htmlFor="pta-task">Task description</Label><Textarea id="pta-task" required maxLength={4000} rows={4} value={draft.taskDescription} onChange={e=>change({taskDescription:e.target.value})}/></div>
     <div className="space-y-2"><Label htmlFor="pta-responsible">Responsible person (name)</Label><Input id="pta-responsible" required maxLength={160} value={draft.responsibleName} onChange={e=>change({responsibleName:e.target.value})}/></div>
     <div className="space-y-2"><Label htmlFor="pta-supervisor">Supervisor who will verify</Label><NativeSelect id="pta-supervisor" required disabled={people.isPending||people.isError} value={draft.supervisorId} onChange={e=>change({supervisorId:e.target.value})}><option value="">Choose a supervisor</option>{people.data?.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect>
      {people.isError&&<p role="alert">Could not load workspace members. <Button type="button" variant="outline" onClick={()=>void people.refetch()}>Retry members</Button></p>}
     </div>
    </div></section>
    <section className="min-w-0 space-y-4 border-t border-border pt-5"><h2 className="type-title">Hazards, risks and control measures</h2><p className="text-sm text-muted-foreground">Keep each hazard beside its corresponding risk and controls.</p><div className="space-y-5">
     {draft.hazards.map((h,index)=><fieldset key={h.key} className="min-w-0 space-y-3 rounded-xl bg-muted p-4"><legend className="px-1 font-semibold">Hazard {index+1}</legend><div className="grid min-w-0 gap-4 lg:grid-cols-3">
      {(["hazard","risk","controls"] as const).map(key=><div key={key} className="min-w-0 space-y-2"><Label htmlFor={"pta-"+h.key+"-"+key}>{key==="hazard"?"Hazard":key==="risk"?"Corresponding risk":"Control measures"}</Label><Textarea id={"pta-"+h.key+"-"+key} rows={4} required maxLength={2000} value={h[key]} onChange={e=>change({hazards:draft.hazards.map(item=>item.key===h.key?{...item,[key]:e.target.value}:item)})}/></div>)}</div>
      <RecordAction action="delete" label={`Remove hazard ${index + 1}`} disabled={draft.hazards.length===1} onClick={()=>change({hazards:draft.hazards.filter(item=>item.key!==h.key)})} /></fieldset>)}
     <Button type="button" variant="outline" disabled={draft.hazards.length>=100} onClick={()=>change({hazards:[...draft.hazards,{key:crypto.randomUUID(),hazard:"",risk:"",controls:""}]})}>Add hazard, risk and controls</Button>
    </div></section>
    <section className="min-w-0 space-y-4 border-t border-border pt-5"><h2 className="type-title">Team</h2><p className="text-sm text-muted-foreground">Add the team before verification. Attendance times are recorded from the saved assessment after authorization.</p><div className="space-y-4">
     {draft.team.map((member,index)=><div key={member.key} className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end"><div className="min-w-0 flex-1 space-y-2"><Label htmlFor={"pta-member-"+member.key}>Team member {index+1}</Label><Input id={"pta-member-"+member.key} required maxLength={160} value={member.name} onChange={e=>change({team:draft.team.map(item=>item.key===member.key?{...item,name:e.target.value}:item)})}/></div><RecordAction action="delete" label={`Remove member ${index + 1}`} disabled={draft.team.length===1} onClick={()=>change({team:draft.team.filter(item=>item.key!==member.key)})} /></div>)}
     <Button type="button" variant="outline" disabled={draft.team.length>=100} onClick={()=>change({team:[...draft.team,{key:crypto.randomUUID(),name:""}]})}>Add team member</Button>
    </div></section>
    <section className="min-w-0 space-y-4 border-t border-border pt-5"><h2 className="type-title">Permit and job card</h2><div className="grid min-w-0 gap-5 sm:grid-cols-2">
     <div className="space-y-3"><Label htmlFor="pta-permit">Permit required?</Label><NativeSelect id="pta-permit" value={draft.permitRequired?"yes":"no"} onChange={e=>change({permitRequired:e.target.value==="yes"})}><option value="no">No</option><option value="yes">Yes</option></NativeSelect>
      {draft.permitRequired&&<div className="space-y-2"><Label htmlFor="pta-permit-number">Permit number</Label><Input id="pta-permit-number" required maxLength={120} value={draft.permitNumber} onChange={e=>change({permitNumber:e.target.value})}/></div>}</div>
     <div className="space-y-3"><Label htmlFor="pta-job">Job card done?</Label><NativeSelect id="pta-job" value={draft.jobCardDone?"yes":"no"} onChange={e=>change({jobCardDone:e.target.value==="yes"})}><option value="no">No</option><option value="yes">Yes</option></NativeSelect>
      {draft.jobCardDone&&<div className="space-y-2"><Label htmlFor="pta-job-number">Job-card number</Label><Input id="pta-job-number" required maxLength={120} value={draft.jobCardNumber} onChange={e=>change({jobCardNumber:e.target.value})}/></div>}</div>
    </div></section>
   </fieldset>
   {(problem||save.isError)&&<p role="alert" className="text-destructive">{problem||errorMessage(save.error)}</p>}
   <div className="form-actions"><Button type="submit" className="w-full sm:w-auto" disabled={save.isPending||people.isPending||people.isError||formDraft.state==="recoverable"} loading={save.isPending}>Save assessment online</Button></div>
  </form>}
 </section>;
}

