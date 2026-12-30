"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { SearchField } from "@/components/ui/search-field";
import { useEffect,useMemo,useState } from "react";
import Link from "next/link";
import { Card,CardContent,CardHeader,CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { recordHref } from "@/lib/resource-links";
import type { SheqAudit } from "@/lib/types";

function dueTime(value?:string) {
 if(!value)return Infinity;
 const time=new Date(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+"T00:00:00":value).getTime();
 return Number.isFinite(time)?time:Infinity;
}
export function AuditActionItems({audits,canCreateCapa=false}:{audits:SheqAudit[];canCreateCapa?:boolean}) {
 const [search,setSearch]=useRegisterValue("sheq-audit/audit-action-items:search", ""),[status,setStatus]=useRegisterValue("sheq-audit/audit-action-items:status", "open"),[severity,setSeverity]=useState("all"),[requestedPage,setPage]=useState(1),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(timer);},[]);
 const today=new Date(now);today.setHours(0,0,0,0);
 const day=today.getTime();
 const items=useMemo(()=>audits.flatMap(audit=>(audit.nonConformances??[]).map((action,index)=>{
  const completed=action.actionStatus==="Completed";
  const due=dueTime(action.actionDueDate);
  const overdue=!completed&&(action.actionStatus==="Overdue"||due<day);
  return {audit,action,index,due,completed,overdue,status:completed?"Completed":overdue?"Overdue":action.actionStatus||"Open"};
 })),[audits,day]);
 const open=items.filter(item=>!item.completed).length,overdue=items.filter(item=>item.overdue).length;
 const term=search.trim().toLocaleLowerCase();
 const rank={Critical:0,Major:1,Minor:2};
 const filtered=items.filter(item=>
  (status==="all"||status==="open"&&!item.completed||status==="overdue"&&item.overdue||status==="progress"&&item.action.actionStatus==="In Progress"&&!item.completed||status==="completed"&&item.completed)
  &&(severity==="all"||item.action.severity===severity)
  &&(!term||[item.audit.auditName,item.action.description,item.action.correctiveActionsProposed,item.action.preventiveActionsProposed,item.action.actionAssignedTo].some(value=>value?.toLocaleLowerCase().includes(term)))
 ).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||Number(a.completed)-Number(b.completed)||(a.due===b.due?0:a.due-b.due)||(rank[a.action.severity]??2)-(rank[b.action.severity]??2)||a.audit.id.localeCompare(b.audit.id)||a.index-b.index);
 const pages=Math.max(1,Math.ceil(filtered.length/5)),page=Math.min(requestedPage,pages);
 const visible=filtered.slice((page-1)*5,page*5);
 return <Card id="audit-action-items" aria-labelledby="audit-action-items-title">
  <CardHeader><CardTitle id="audit-action-items-title">Action items</CardTitle><p className="text-sm text-muted-foreground">{open} open · {overdue} overdue</p></CardHeader>
  <CardContent className="min-w-0 space-y-4">
   <div className="grid min-w-0 gap-3 sm:grid-cols-3">
    <SearchField aria-label="Search audit action items" placeholder="Search actions, audits or owners" maxLength={200} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} />
    <label className="block space-y-1"><span className="sr-only">Action status</span><NativeSelect aria-label="Filter audit actions by status" value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="open">Open actions</option><option value="overdue">Overdue</option><option value="progress">In progress</option><option value="completed">Completed</option><option value="all">All actions</option></NativeSelect></label>
    <label className="block space-y-1"><span className="sr-only">Action severity</span><NativeSelect aria-label="Filter audit actions by severity" value={severity} onChange={event=>{setSeverity(event.target.value);setPage(1);}}><option value="all">All severities</option><option value="Critical">Critical</option><option value="Major">Major</option><option value="Minor">Minor</option></NativeSelect></label>
   </div>
   <p className="text-sm text-muted-foreground" role="status">{filtered.length} matching {filtered.length===1?"action":"actions"}</p>
   {visible.length?<div role="region" aria-label="Audit action items" tabIndex={0} className="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-h-[min(60dvh,36rem)] md:overflow-y-auto md:overscroll-contain"><ul className="space-y-3 p-1">{visible.map(({audit,action,index,status:label,overdue,completed,due})=><li key={audit.id+":"+action.id} className="app-card min-w-0 space-y-3 rounded-lg bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground tabular-nums">{audit.auditName} · NC {index+1}</p><h3 className="mt-1 whitespace-normal break-normal font-medium">{action.description||"Audit follow-up action"}</h3></div><span className={"text-sm font-medium "+(overdue?"text-destructive":completed?"text-muted-foreground":"text-primary")}>{label}</span></div>
    <dl className="grid min-w-0 gap-2 text-sm sm:grid-cols-3"><div><dt className="text-muted-foreground">Owner</dt><dd className="break-normal">{action.actionAssignedTo||"Unassigned"}</dd></div><div><dt className="text-muted-foreground">Due date</dt><dd>{Number.isFinite(due)?new Date(due).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}):"Not set"}</dd></div><div><dt className="text-muted-foreground">Severity</dt><dd>{action.severity}</dd></div></dl>
    {(action.correctiveActionsProposed||action.preventiveActionsProposed)&&<details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Action details</summary><div className="space-y-3 pb-2 text-sm">{action.correctiveActionsProposed&&<div><h4 className="font-medium">Corrective action</h4><p className="whitespace-pre-wrap break-normal">{action.correctiveActionsProposed}</p></div>}{action.preventiveActionsProposed&&<div><h4 className="font-medium">Preventive action</h4><p className="whitespace-pre-wrap break-normal">{action.preventiveActionsProposed}</p></div>}</div></details>}
    {canCreateCapa&&<Button asChild variant="outline" size="sm"><Link href={"/sheq-audit/capa?audit="+encodeURIComponent(audit.id)+"&finding="+encodeURIComponent(action.id)}>Create or open CAPA</Link></Button>}
    <Link className="ui-text-link" aria-label={"Open action for "+(action.description||"non-conformance "+(index+1))} href={recordHref("sheqAudits",audit.id,{section:"nonConformances",itemId:action.id})}>Open action</Link>
   </li>)}</ul></div>:<p className="py-4 text-sm text-muted-foreground">{items.length?"No audit actions match these filters.":"Audit action items will appear here when non-conformances are recorded."}</p>}
   {filtered.length>5&&<nav aria-label="Audit action pagination" className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button><span className="text-sm">Page {page} of {pages}</span><Button type="button" variant="outline" disabled={page===pages} onClick={()=>setPage(page+1)}>Next</Button></nav>}
  </CardContent>
 </Card>;
}
