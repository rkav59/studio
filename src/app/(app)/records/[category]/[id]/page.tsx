"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { toIso, Timestamp } from "@/lib/supabase/serialization";
import { db, getSupabase } from "@/lib/supabase/client";
import { doc, getDoc, updateDoc } from "@/lib/supabase/records";
import { pendingIncidents, onOutboxChanged } from "@/lib/offline/incident-outbox";
import { reviewIncidents } from "@/lib/incident-review";
import { classificationState } from "@/lib/audit-workflows";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";

const categories: Record<string,string> = { incidents:"Incident report", manualHazards:"Hazard", manualRiskAssessments:"Risk assessment", riskRegisterEntries:"Risk register entry", sheqAudits:"Audit", sheMeetings:"Meeting", shePrograms:"Programme", contractors:"Contractor", permitsToWork:"Permit", jobCards:"Job card", ptwSupervisionRecords:"Supervision", emergencyPlans:"Emergency plan", emergencyResources:"Emergency resource", mockDrills:"Drill", ppeItems:"PPE item", ppeIssuances:"PPE issuance", ppeInspections:"PPE inspection", ppeJobRoleMatrix:"PPE role matrix", trainingCourses:"Course", trainingRecords:"Training record", trainingJobRoleMatrix:"Training role matrix", industrialHygieneSamples:"Hygiene sample", similarExposureGroups:"Exposure group", wellnessPrograms:"Wellness programme", kpiThresholds:"KPI target", userChecklistTemplates:"Checklist", medicalTestRecords:"Medical record", environmental_readings:"Environmental reading" };
const labels: Record<string,string> = { description:"Description", hazardDescription:"Observed hazard", activityDescription:"Activity", location:"Location", timestamp:"Occurrence time", dateIdentified:"Identified on", reportedBy:"Reported by", identifiedBy:"Identified by", status:"Status", classification:"Classification", isRecordable:"Recordable", lostWorkDays:"Lost workdays", isFatality:"Fatality", reportingBasis:"Reporting basis", reviewedBy:"Reviewed by", reviewedAt:"Reviewed on" };
const hidden = new Set(["userId","organizationId","id","classificationStatus","classificationReviews"]);
const field = "block w-full rounded-md border bg-background p-3 text-base focus-visible:ring-2 focus-visible:ring-blue-700";
export default function RecordDetail() {
  const { category, id } = useParams<{category:string;id:string}>();
  const { user, userProfile } = useAuth();
  const cache=useQueryClient();
  const [version,setVersion]=useState(0), [notice,setNotice]=useState("");
  useEffect(() => onOutboxChanged(() => setVersion(v=>v+1)), []);
  const key=["record-detail",user?.uid,userProfile?.organizationId,category,id,version];
  const record=useQuery({queryKey:key,enabled:!!user && !!userProfile, retry:false, queryFn:async()=>{
    if(!categories[category]) throw Error("This record type has no detail view.");
    if(category==="incidents"){
      const pending=await pendingIncidents(user!.uid,userProfile!.organizationId).catch(()=>[]);
      const receipt=pending.find(item=>item.id===id);
      if(receipt) return {data:receipt.payload as Record<string,unknown>,local:true,queuedAt:receipt.queuedAt,error:receipt.error};
      if (["admin","she_officer"].includes(userProfile!.role)) { const match=(await reviewIncidents(id))[0]; if(!match) throw Error("Report unavailable."); return {data:match as unknown as Record<string,unknown>,local:false,queuedAt:"",error:""}; }
    }
    if(category === "environmental_readings") { const response=await getSupabase().from("environmental_readings").select("*").eq("id",id).single(); if(response.error) throw response.error; return {data:response.data as Record<string,unknown>,local:false,queuedAt:"",error:""}; }
    const result=await getDoc(doc(db,category,id));
    if(!result.exists()) throw Error("Record unavailable or you do not have access.");
    return {data:result.data() as Record<string,unknown>,local:false,queuedAt:"",error:""};
  }});
  const manager=["admin","she_officer"].includes(userProfile?.role??"");
  const review=useMutation({mutationFn:async(form:HTMLFormElement)=>{
    if(!manager || !record.data || record.data.local) throw Error("An officer must review a synced record.");
    const values=new FormData(form), basis=String(values.get("basis")??"").trim();
    if(!basis) throw Error("Enter the reporting basis used for this classification.");
    const isRecordable=values.get("recordable")==="yes";
    const classification=String(values.get("classification"));
    if(["Recordable","Lost Time"].includes(classification) && !isRecordable) throw Error("Recordable and lost-time classifications require a recordable decision.");
    const response=await getSupabase().rpc("classify_incident",{record_id:id,decision:{classification,isRecordable,lostWorkDays:Number(values.get("days")??0),isFatality:values.get("fatality")==="on",reportingBasis:basis},expected_reviewed_at:record.data.data.reviewedAt??null}); if(response.error)throw response.error;
  },onSuccess:async()=>{
    setNotice("Classification saved. Dashboard figures will refresh.");
    await cache.invalidateQueries({queryKey:["record-detail"]});
    await cache.invalidateQueries({queryKey:["incidents"]});
    await cache.invalidateQueries({queryKey:["vision-dashboard"]});
  }});
  const back=category==="incidents"?"/risk-management/incidents":category==="manualHazards"?"/risk-management/hazards":"/workspace";
  return <main className="mx-auto max-w-4xl space-y-5 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={back}>Open register</Link></Button>{["incidents","manualHazards"].includes(category) && <Button asChild variant="outline"><Link href={category==="incidents"?"/risk-management/incidents/new":"/risk-management/hazards/new"}>Log another report</Link></Button>}</div>
    <h1 className="text-2xl font-semibold">{categories[category]??"Record"}</h1><p className="text-sm">Report ID: {id}</p>
    {record.isPending?<p role="status">Loading report…</p>:record.isError?<div role="alert"><p>{record.error.message}</p><Button onClick={()=>void record.refetch()}>Retry loading report</Button></div>:<>
      <p role="status" className="rounded-xl border p-4">{record.data.local?"Saved on this device — awaiting sync. Keep this browser’s data until it reaches the server.":"Synced — saved on the server."}{record.data.queuedAt && " Saved "+new Date(record.data.queuedAt).toLocaleString()}{record.data.error && " Last sync attempt failed; retry from the sync banner."}</p>
      {category==="incidents" && <p className="font-semibold">{classificationState(record.data.data)}{record.data.data.reportingBasis ? " · Reporting basis: "+String(record.data.data.reportingBasis):" · Reporting basis not yet confirmed"}</p>}
      <dl className="grid gap-4 rounded-xl border bg-card p-5">{Object.entries(record.data.data).filter(([name])=>!hidden.has(name)).map(([name,value])=><div key={name}><dt className="font-semibold">{labels[name]??name.replace(/([a-z])([A-Z])/g,"$1 $2")}</dt><dd className="whitespace-pre-wrap">{value===null || value===undefined?"Not provided":value instanceof Timestamp?toIso(value):typeof value==="object"?JSON.stringify(value,null,2):typeof value==="boolean"?(value?"Yes":"No"):String(value)}</dd></div>)}</dl>
      {category === "incidents" && Array.isArray(record.data.data.classificationReviews) && record.data.data.classificationReviews.length > 0 && <section className="rounded-xl border bg-card p-5" aria-label="Classification review history">
        <h2 className="text-lg font-semibold">Classification review history</h2>
        <ol className="mt-3 space-y-3">{record.data.data.classificationReviews.map((item, index) => {
          const entry = item as Record<string, unknown>;
          return <li key={String(entry.reviewedAt ?? index)} className="rounded-lg border p-3">
            <p className="font-semibold">{String(entry.classification ?? "Unclassified")} · {entry.isRecordable === true ? "Recordable" : "Not recordable"}</p>
            <p className="text-sm text-muted-foreground">{entry.reviewedAt ? new Date(String(entry.reviewedAt)).toLocaleString() : "Date unavailable"} · {Number(entry.lostWorkDays ?? 0)} lost workdays</p>
            <p className="mt-1 text-sm">Basis: {String(entry.reportingBasis ?? "Not provided")}</p>
          </li>;
        })}</ol>
      </section>}
      {manager && category==="incidents" && !record.data.local && <form onSubmit={e=>{e.preventDefault();if(!review.isPending)review.mutate(e.currentTarget);}} className="grid gap-4 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Officer classification review</h2>
        <label>Reporting basis or site procedure<input className={field} name="basis" required defaultValue={String(record.data.data.reportingBasis??"")} /></label>
        <label>Classification<select className={field} name="classification" defaultValue={String(record.data.data.classification??"Other")}>{["First Aid","Recordable","Lost Time","Fatality MVA","Non-Fatality MVA","Property Damage MVA","Environmental","Security","Other"].map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Recordable decision<select className={field} name="recordable" required defaultValue=""><option value="" disabled>Select a decision</option><option value="yes">Recordable</option><option value="no">Not recordable under the stated basis</option></select></label>
        <label>Lost workdays<input className={field} type="number" name="days" required min="0" step="1" defaultValue={Number(record.data.data.lostWorkDays??0)} /></label>
        <label><input type="checkbox" name="fatality" defaultChecked={record.data.data.isFatality===true} /> Fatality confirmed</label>
        <Button type="submit" loading={review.isPending}>Save classification review</Button>{review.isError && <p role="alert">{review.error.message}</p>}
      </form>}
      {notice && <p role="status">{notice}</p>}
    </>}
  </main>;
}

