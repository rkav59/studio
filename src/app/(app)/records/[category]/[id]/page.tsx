"use client";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { recordEditHref } from "@/lib/resource-links";
import { RecordDocument } from "@/components/records/record-document";
import { BackButton } from "@/components/ui/back-button";
import { recordTypes } from "@/lib/record-presentation";
import { PageHeading } from "@/components/ui/page-heading";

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

const categories = Object.fromEntries(Object.entries(recordTypes).map(([key, value]) => [key, value.label]));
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
    if(category === "environmental_readings" || category === "maintenance_assets") { const response=await getSupabase().from(category).select("*").eq("id",id).single(); if(response.error) throw response.error; return {data:response.data as Record<string,unknown>,local:false,queuedAt:"",error:""}; }
    const result=await getDoc(doc(db,category,id));
    if(!result.exists()) throw Error("Record unavailable or you do not have access.");
    return {data:result.data() as Record<string,unknown>,local:false,queuedAt:"",error:""};
  }});
  useEffect(() => {
    if (!record.data || !window.location.hash) return;
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView({ block: "center" }); target?.focus({ preventScroll: true });
  }, [record.data, category, id]);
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
  const editHref = recordEditHref(category, id);
  const mayEdit = !!record.data && !record.data.local && record.data.data.userId === user?.uid && !!userProfile && ["admin", "she_officer", "she_rep"].includes(userProfile.role);
  const back = recordTypes[category]?.register ?? "/workspace";
  return <main className="mx-auto max-w-4xl space-y-5 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap gap-2"><BackButton href={back} label="Back to register" />{["incidents","manualHazards"].includes(category) && <Button asChild variant="outline"><Link href={category==="incidents"?"/risk-management/incidents/new":"/risk-management/hazards/new"}>Log another report</Link></Button>}</div>
    <PageHeading>{categories[category] ?? "Record"}</PageHeading>
    {mayEdit && editHref && <Button asChild><Link href={editHref}>Edit this record</Link></Button>}
    {record.data && <Button variant="outline" className="print:hidden" onClick={() => window.print()}>Print record / Save as PDF</Button>}
    {record.isPending?<p role="status">Loading report…</p>:record.isError?<div role="alert"><p>{record.error.message}</p><Button onClick={()=>void record.refetch()}>Retry loading report</Button></div>:<>
      <p role="status" className="rounded-xl border p-4">{record.data.local?"Saved on this device — awaiting sync. Keep this browser’s data until it reaches the server.":"Synced — saved on the server."}{record.data.queuedAt && " Saved "+new Date(record.data.queuedAt).toLocaleString()}{record.data.error && " Last sync attempt failed; retry from the sync banner."}</p>
      {category==="incidents" && <p className="font-semibold">{classificationState(record.data.data)}{record.data.data.reportingBasis ? " · Reporting basis: "+String(record.data.data.reportingBasis):" · Reporting basis not yet confirmed"}</p>}
      <RecordDocument category={category} id={id} data={record.data.data} local={record.data.local} />
      {manager && category==="incidents" && !record.data.local && <form onSubmit={e=>{e.preventDefault();if(!review.isPending)review.mutate(e.currentTarget);}} className="grid gap-4 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Officer classification review</h2>
        <label>Reporting basis or site procedure<Input className={field} name="basis" required defaultValue={String(record.data.data.reportingBasis??"")} /></label>
        <label>Classification<NativeSelect name="classification" defaultValue={String(record.data.data.classification??"Other")}>{["First Aid","Recordable","Lost Time","Fatality MVA","Non-Fatality MVA","Property Damage MVA","Environmental","Security","Other"].map(value=><option key={value}>{value}</option>)}</NativeSelect></label>
        <label>Recordable decision<NativeSelect name="recordable" required defaultValue=""><option value="" disabled>Select a decision</option><option value="yes">Recordable</option><option value="no">Not recordable under the stated basis</option></NativeSelect></label>
        <label>Lost workdays<Input className={field} type="number" name="days" required min="0" step="1" defaultValue={Number(record.data.data.lostWorkDays??0)} /></label>
        <label><input type="checkbox" name="fatality" defaultChecked={record.data.data.isFatality===true} /> Fatality confirmed</label>
        <Button type="submit" loading={review.isPending}>Save classification review</Button>{review.isError && <p role="alert">{review.error.message}</p>}
      </form>}
      {notice && <p role="status">{notice}</p>}
    </>}
  </main>;
}
