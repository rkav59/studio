"use client";
import { useOperationalSubmission } from "@/hooks/use-operational-form";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { RecordName } from "@/components/ui/record-name";
import { StatusBadge } from "@/components/ui/status-badge";
import { SearchField } from "@/components/ui/search-field";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/ui/back-button";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { collection,getDocs,query,where } from "@/lib/supabase/records";
import { db } from "@/lib/supabase/client";
import type { SheqAudit } from "@/lib/types";
import { messageFor,memberName,listMembers } from "@/lib/supabase/investigations";
import { capaStatuses,capaHref,capaCsv,filterCapas,isCapaOverdue,listCapas,saveText,startCapa } from "@/lib/audit-capa";

export function CapaRegister() {
 const {user,userProfile}=useAuth(), router=useRouter(),params=useSearchParams(),client=useQueryClient();
 const [search,setSearch]=useRegisterValue("sheq-audit/capa-register:search", ""),[status,setStatus]=useRegisterValue("sheq-audit/capa-register:status", ""),[severity,setSeverity]=useState(""),[mine,setMine]=useState(false),[overdue,setOverdue]=useState(false),[page,setPage]=useRegisterValue("sheq-audit/capa-register:page", 0);
 const [creating,setCreating]=useState(!!params.get("audit")),[auditId,setAudit]=useState(params.get("audit")||""),[findingId,setFinding]=useState(params.get("finding")||"");
 const [day,setDay]=useState(()=>new Date());
 useEffect(()=>{const timer=setInterval(()=>setDay(new Date()),60000);return()=>clearInterval(timer);},[]);
 const enabled=!!user&&!!userProfile;
 const scope=[user?.uid,userProfile?.organizationId].join(":");
 const canCreate=!!userProfile&&["admin","she_officer","she_rep"].includes(userProfile.role);
 const rows=useQuery({queryKey:["auditCapas",scope],queryFn:listCapas,staleTime:30000,refetchInterval:60000,enabled});
 const members=useQuery({queryKey:["capaMembers",scope],queryFn:()=>listMembers(userProfile!.organizationId!),enabled});
 const sources=useQuery({queryKey:["capaSourceAudits",scope],queryFn:async()=>{const s=await getDocs(query(collection(db,"sheqAudits"),where("userId","==",user!.uid)));return s.docs.map(d=>({...d.data(),id:d.id}) as SheqAudit);},enabled:enabled&&canCreate&&creating});
 const runCreate = useOperationalSubmission();
 const selectedAuditId = auditId || (sources.data?.length === 1 ? sources.data[0].id : "");
 const selected = sources.data?.find(audit => audit.id === selectedAuditId);
 const findings = selected?.nonConformances?.filter(finding => finding.id && finding.description?.trim()) ?? [];
 const selectedFindingId = findingId || (findings.length === 1 ? findings[0].id : "");
 const validFinding = findings.some(finding => finding.id === selectedFindingId);
 const create=useMutation({mutationFn:()=>startCapa(selectedAuditId,selectedFindingId),onSuccess:async id=>{await client.invalidateQueries({queryKey:["auditCapas"]});const draft = params.get("mimoDraft");
 if (draft && selectedAuditId === params.get("audit")) {
   router.push(capaHref(id) + "?mimoDraft=" + encodeURIComponent(draft));
 } else router.push(capaHref(id));}});
 const data=rows.data||[];
 const filtered=useMemo(()=>filterCapas(data,{search,status,severity,mine,userId:user?.uid||"",overdue}),[data,search,status,severity,mine,user?.uid,overdue,day]);
 const visible=filtered.slice(Math.min(page,Math.max(0,Math.ceil(filtered.length/20)-1))*20,Math.min(page,Math.max(0,Math.ceil(filtered.length/20)-1))*20+20);
 const open=data.filter(c=>!["closed","cancelled"].includes(c.status));
 function reset(){setPage(0);}
 if(!enabled||rows.isLoading)return <PageLoadingSkeleton/>;
 return <div className="min-w-0 space-y-6">
  <BackButton href="/sheq-audit" label="Back to SHE Audits"/>
  <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0 flex-1"><h1>SHE audit CAPA</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Corrective and preventive actions from audit findings, through verified closure. Counts reflect records you can access.</p></div><div className="flex w-full flex-wrap gap-3 sm:w-auto lg:shrink-0"><Button className="flex-1 sm:flex-none" variant="outline" disabled={!filtered.length} onClick={()=>saveText("SHEiQpro-CAPA-register.csv",capaCsv(filtered,id=>memberName(members.data||[],id)),"text/csv;charset=utf-8")}>Export register</Button>{canCreate&&<Button className="flex-1 sm:flex-none" onClick={()=>setCreating(!creating)}>{creating?"Hide creation form":"Create CAPA"}</Button>}</div></header>
  {rows.error&&<div role="alert" className="space-y-2 text-destructive"><p>{messageFor(rows.error)}</p><Button variant="outline" onClick={()=>rows.refetch()}>Retry</Button></div>}
  <dl aria-label="CAPA summary" className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-4 lg:grid-cols-4">
    {[
      ["Open CAPAs", open.length],
      ["Overdue", data.filter(c => isCapaOverdue(c)).length],
      ["Awaiting verification", data.filter(c => c.status === "verification").length],
      ["Verified closed", data.filter(c => c.status === "closed").length],
    ].map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="type-title mt-1 tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>
  {creating&&canCreate&&<Card><CardHeader><CardTitle role="heading" aria-level={2}>Create from an audit finding</CardTitle></CardHeader><CardContent><form className="space-y-4" onSubmit={e=>{e.preventDefault();if(!create.isPending&&validFinding)void runCreate(async()=>{await create.mutateAsync().catch(()=>{});});}}>
   <div className="grid gap-4 sm:grid-cols-2"><label className="space-y-2"><span>Audit</span><NativeSelect required disabled={create.isPending||sources.isLoading} value={selectedAuditId} onChange={e=>{setAudit(e.target.value);setFinding("");}}><option value="">Choose an audit</option>{sources.data?.map(a=><option key={a.id} value={a.id}>{a.auditName}</option>)}</NativeSelect></label>
   <label className="space-y-2"><span>Non-conformance</span><NativeSelect required disabled={create.isPending||!selected} value={selectedFindingId} onChange={e=>setFinding(e.target.value)}><option value="">Choose a finding</option>{findings.map((n,i)=><option key={n.id} value={n.id}>NC {i+1} · {n.severity} · {n.description}</option>)}</NativeSelect></label></div>
   <p className="text-sm text-muted-foreground">One CAPA per finding. Selecting an existing finding opens its CAPA. Original finding details are retained as a source snapshot.</p>
   {sources.error&&<p role="alert" className="text-destructive">{messageFor(sources.error)}</p>}
   {sources.data?.length===0&&<p>No audits are available. <Link className="text-primary underline" href="/sheq-audit/program">Record an audit and its findings first.</Link></p>}
   {create.error&&<p role="alert" className="text-destructive">{messageFor(create.error)}</p>}
   <div className="form-actions"><Button type="submit" loading={create.isPending} disabled={create.isPending||!validFinding||!!sources.error}>Create or open CAPA</Button></div>
  </form></CardContent></Card>}
  <Card><CardHeader className="pb-4 sm:pb-4"><CardTitle role="heading" aria-level={2}>CAPA register</CardTitle></CardHeader><CardContent className="space-y-4">
   <div className="space-y-3">
   <div className="grid gap-3 sm:grid-cols-3"><SearchField aria-label="Search CAPAs" placeholder="Search CAPA, audit or action" value={search} maxLength={200} onChange={e=>{setSearch(e.target.value);reset();}} />
   <NativeSelect aria-label="Filter CAPAs by status" value={status} onChange={e=>{setStatus(e.target.value);reset();}}><option value="">All statuses</option>{Object.entries(capaStatuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</NativeSelect>
   <NativeSelect aria-label="Filter CAPAs by severity" value={severity} onChange={e=>{setSeverity(e.target.value);reset();}}><option value="">All severities</option>{["Minor","Major","Critical"].map(s=><option key={s}>{s}</option>)}</NativeSelect></div>
   <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><div className="flex flex-wrap gap-x-6 gap-y-1"><label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted"><input type="checkbox" checked={mine} onChange={e=>{setMine(e.target.checked);reset();}}/>My responsibilities</label><label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted"><input type="checkbox" checked={overdue} onChange={e=>{setOverdue(e.target.checked);reset();}}/>Overdue only</label></div>
   <p role="status" className="shrink-0 text-sm text-muted-foreground tabular-nums">{filtered.length} matching CAPAs</p></div></div>
   {!rows.error&&!filtered.length&&<p className="rounded-lg bg-muted/40 px-4 py-5 text-sm leading-6 text-muted-foreground">{data.length?"No CAPAs match these filters.":"No CAPAs have been created yet."}</p>}
   {visible.length>0&&<ul className="divide-y divide-border border-y border-border">{visible.map(c=><li key={c.id} className="min-w-0 space-y-3 py-4">
    <div className="flex flex-wrap justify-between gap-3"><div className="min-w-0"><p className="text-sm text-muted-foreground">CAPA-{c.number} · {c.source.auditName}</p><h2 className="mt-1 font-semibold break-words"><RecordName href={capaHref(c.id)}>{c.title || `CAPA-${c.number}`}</RecordName></h2></div><p className="flex flex-wrap gap-2"><StatusBadge>{capaStatuses[c.status]}</StatusBadge>{isCapaOverdue(c) && <StatusBadge>Overdue</StatusBadge>}</p></div>
    <dl className="grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-muted-foreground">Lead</dt><dd>{memberName(members.data||[],c.lead_id)}</dd></div><div><dt className="text-muted-foreground">Severity</dt><dd>{c.severity}</dd></div><div><dt className="text-muted-foreground">Action progress</dt><dd>{c.audit_capa_actions.filter(a=>a.completed_at).length} of {c.audit_capa_actions.length} complete</dd></div></dl>
   </li>)}</ul>}
   {filtered.length>20&&<nav aria-label="CAPA pagination" className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {Math.min(page+1,Math.ceil(filtered.length/20))} of {Math.ceil(filtered.length/20)}</span><Button variant="outline" disabled={(page+1)*20>=filtered.length} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>}
  </CardContent></Card>
 </div>;
}

