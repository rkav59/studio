"use client";
import { PageHeading } from "@/components/ui/page-heading";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/supabase/client";
import { addDoc, collection, getDocs, query, where, Timestamp } from "@/lib/supabase/records";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toIso } from "@/lib/supabase/serialization";
import { inspectionOutcome } from "@/lib/audit-workflows";
const checks = ["Rated capacity marking and planned load", "Operator authorisation and communication", "Controls, brakes, travel and limit devices", "Hook, latch, chain and wire rope condition", "Sling identification and condition", "Rigging, exclusion zone and load path", "Equipment status, maintenance and local procedure"];
const classes=["Overhead crane","Mobile crane","Hoist"];
const field="block w-full rounded-lg border bg-background p-3 text-base focus-visible:ring-2 focus-visible:ring-blue-700";
type LiftRecord={id:string;module:string;activityDescription:string;location:string;hazardDescription:string;liftChecks:string[];liftStatus:string;identifiedBy:string;liftCapacity?:number;liftPlannedLoad?:number;liftUnit?:string;liftNaCount?:number;liftNaReason?:string;equipmentClass?:string;dateIdentified?:unknown;mandatoryChecks?:number[]};
export default function CraneHoistSafety(){
 const {user,userProfile}=useAuth();const cache=useQueryClient();const [result,setResult]=useState<Record<string,string>>({});const [equipmentClass,setClass]=useState(classes[0]);const [notice,setNotice]=useState("");
 const manager=["admin","she_officer"].includes(userProfile?.role??"");const canInspect=manager;const key=["crane-hoist-safety",user?.uid,userProfile?.organizationId];
 const records=useQuery({queryKey:key,enabled:!!userProfile,queryFn:async()=>{const rows=await getDocs(query(collection(db,"manualHazards"),where("organizationId","==",userProfile!.organizationId)));return rows.docs.filter(r=>["crane-hoist-safety","crane-checklist-profile"].includes(r.data().module)).map(r=>({...r.data(),id:r.id} as LiftRecord));}});
 const profiles=(records.data?.filter(r=>r.module==="crane-checklist-profile")??[]).sort((a,b)=>Date.parse(toIso(a.dateIdentified))-Date.parse(toIso(b.dateIdentified)));
 const profile=profiles.filter(r=>r.equipmentClass===equipmentClass).at(-1);
 const mandatory=profile?.mandatoryChecks??checks.map((_,i)=>i);
 const configuration=useMutation({mutationFn:async(form:HTMLFormElement)=>{
   if(!manager||!user)throw Error("A competent reviewer with officer access must configure mandatory checks.");
   const data=new FormData(form);const selected=checks.map((_,i)=>i).filter(i=>data.has("mandatory-"+i));
   await addDoc(collection(db,"manualHazards"),{module:"crane-checklist-profile",equipmentClass,userId:user.uid,organizationId:userProfile!.organizationId,activityDescription:"Mandatory checks: "+equipmentClass,hazardDescription:"Inspection checklist configuration",location:"Workspace",identifiedBy:user.displayName||user.uid,dateIdentified:Timestamp.now(),mandatoryChecks:selected});
 },onSuccess:()=>{void cache.invalidateQueries({queryKey:key});setNotice("Checklist requirements saved.");}});
 const save=useMutation({mutationFn:async(form:HTMLFormElement)=>{
  if(!user||!canInspect)throw Error("Your role cannot record inspections.");const data=new FormData(form);const value=(name:string)=>String(data.get(name)||"").trim();
  if(checks.some(check=>!result[check]))throw Error("Assess every inspection item.");
  const load=Number(value("load")),capacity=Number(value("capacity"));if(!capacity||!load||load>capacity)throw Error("Enter a planned load within rated capacity.");
  const outcome=inspectionOutcome(checks.map(c=>result[c]),mandatory);if(outcome.notApplicable&&!value("naReason"))throw Error("Explain why the selected checks are not applicable.");
  await addDoc(collection(db,"manualHazards"),{module:"crane-hoist-safety",userId:user.uid,organizationId:userProfile!.organizationId,activityDescription:"Crane/hoist inspection - "+value("asset"),location:value("location"),hazardDescription:outcome.defects?"Inspection defects recorded":"Pre-use inspection recorded",potentialConsequences:value("notes"),dateIdentified:Timestamp.now(),identifiedBy:user.displayName||user.uid,liftChecks:checks.map(c=>c+": "+result[c]),liftStatus:outcome.status,liftCapacity:capacity,liftPlannedLoad:load,liftUnit:value("unit"),liftNaCount:outcome.notApplicable,liftNaReason:value("naReason"),equipmentClass,mandatoryChecks:mandatory,checklistProfileId:profile?.id??"default-all-mandatory",localReference:value("reference")});form.reset();setResult({});setNotice("Inspection recorded. This is not authorisation to operate.");
 },onSuccess:()=>cache.invalidateQueries({queryKey:key})});
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!save.isPending)save.mutate(e.currentTarget);}
 function exportHistory(){
   const rows=(records.data??[]).filter(r=>r.module==="crane-hoist-safety");
   const quote=(v:unknown)=>String.fromCharCode(34)+String(v??"").replace(/^[=+@-]/,match=>String.fromCharCode(39)+match).replaceAll(String.fromCharCode(34),String.fromCharCode(34,34))+String.fromCharCode(34);
   const csv=[["ID","Equipment","Class","Capacity","Planned load","Unit","Status","N/A count","N/A reason"],...rows.map(r=>[r.id,r.activityDescription,r.equipmentClass,r.liftCapacity,r.liftPlannedLoad,r.liftUnit??"Not recorded — legacy measurement",r.liftStatus,r.liftNaCount??r.liftChecks?.filter(c=>c.endsWith("Not applicable")).length,r.liftNaReason])].map(row=>row.map(quote).join(",")).join("\n");
   const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="crane-inspections.csv";a.click();URL.revokeObjectURL(url);
 }
 return <main className="mx-auto w-full max-w-6xl space-y-6"><PageHeading className="">Crane and Hoist Safety</PageHeading>
 <label>Equipment class<select className={field} value={equipmentClass} onChange={e=>{setClass(e.target.value);setResult({});save.reset();}}>{classes.map(c=><option key={c}>{c}</option>)}</select></label>
 {manager&&<details className="app-card rounded-xl bg-card p-4 sm:p-6"><summary className="cursor-pointer font-semibold">Reviewer: configure mandatory checks for {equipmentClass}</summary><form key={profile?.id??equipmentClass} onSubmit={e=>{e.preventDefault();if(!configuration.isPending)configuration.mutate(e.currentTarget);}} className="grid gap-3 pt-4"><p>Set requirements for this equipment class using the applicable equipment and site procedure. A mandatory check marked N/A prevents a complete inspection outcome.</p>{checks.map((c,i)=><label key={c}><input name={"mandatory-"+i} type="checkbox" defaultChecked={mandatory.includes(i)}/> {c}</label>)}<Button loading={configuration.isPending} type="submit">Save checklist requirements</Button>{configuration.isError&&<p role="alert">{configuration.error.message}</p>}</form></details>}
 {canInspect&&<form onSubmit={submit} onChange={()=>{if(save.isSuccess)save.reset();}} className="app-card grid gap-4 rounded-xl bg-card p-4 sm:p-6"><h2 className="font-semibold">Pre-use inspection</h2>
 <label>Equipment ID<input name="asset" required className={field}/></label><label>Work area<input name="location" required className={field}/></label>
 <label>Load unit<select name="unit" className={field}><option value="kg">Kilograms (kg)</option><option value="tonnes">Metric tonnes (t)</option><option value="lb">Pounds (lb)</option></select></label>
 <div className="grid gap-3 sm:grid-cols-2"><label>Rated capacity<input name="capacity" required type="number" min="0.01" step="any" className={field}/></label><label>Planned load in selected unit<input name="load" required type="number" min="0.01" step="any" className={field}/></label></div>
 {checks.map((c,i)=><fieldset key={c} className="rounded-lg border p-3"><legend>{c}{mandatory.includes(i)?" � Mandatory":""}</legend><div className="flex flex-wrap gap-4">{["Pass","Defect","Not applicable"].map(option=><label key={option} className="inline-flex min-h-12 items-center gap-2"><input type="radio" name={c} required checked={result[c]===option} onChange={()=>setResult({...result,[c]:option})}/> {option}</label>)}</div></fieldset>)}
 <p role="status">{checks.filter(c=>!result[c]).length} unassessed � {Object.values(result).filter(v=>v==="Not applicable").length} not applicable</p>
 <label>Reason for N/A checks<textarea name="naReason" required={Object.values(result).includes("Not applicable")} className={field}/></label><label>Defects, controls or remarks<textarea name="notes" className={field}/></label><label>Applicable site procedure<input name="reference" className={field}/></label>
 <Button type="submit" loading={save.isPending} done={save.isSuccess}>Save crane inspection</Button>{save.isError&&<p role="alert">{save.error.message}</p>}</form>}
 {notice&&<p role="status">{notice}</p>}<section className="app-card space-y-4 rounded-xl bg-card p-4 sm:p-6"><h2 className="font-semibold">Inspection history</h2><Button variant="outline" onClick={exportHistory} disabled={!records.isSuccess}>Export inspection history</Button>{records.isPending&&<p>Loading inspections.</p>}{records.isError&&<Button onClick={()=>void records.refetch()}>Retry loading inspections</Button>}{records.data?.filter(r=>r.module==="crane-hoist-safety").map(item=><article key={item.id} className="app-card min-w-0 space-y-3 rounded-xl bg-card p-4 [overflow-wrap:anywhere]"><strong>{item.activityDescription}</strong><p>{item.liftStatus} � {item.location}</p><p>Rated capacity: {item.liftCapacity} {item.liftUnit??"(unit not recorded - legacy)"} � Planned load: {item.liftPlannedLoad} {item.liftUnit??"(unit not recorded - legacy)"}</p><p>{item.liftNaCount??item.liftChecks?.filter(c=>c.endsWith("Not applicable")).length} N/A checks � {item.liftNaReason??"No N/A reason recorded"}</p><ul>{item.liftChecks?.map(c=><li key={c}>{c}</li>)}</ul><p className="font-semibold">Inspection evidence only. Competent review and site authorisation are required before operation.</p></article>)}</section></main>;
}
