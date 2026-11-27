"use client";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/supabase/client";
import { addDoc, collection, getDocs, query, where, Timestamp } from "@/lib/supabase/records";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
const checks = ["Rated capacity marking and planned load", "Operator authorisation and communication", "Controls, brakes, travel and limit devices", "Hook, latch, chain and wire rope condition", "Sling identification and condition", "Rigging, exclusion zone and load path", "Equipment status, maintenance and local procedure"];
const field = "block w-full rounded-lg border bg-background p-2";
type LiftRecord = { id:string; activityDescription:string; location:string; hazardDescription:string; liftChecks:string[]; liftStatus:string; identifiedBy:string };
export default function CraneHoistSafety() {
 const {user}=useAuth(); const cache=useQueryClient(); const [result,setResult]=useState<Record<string,string>>({});
 const key=["crane-hoist-safety",user?.uid];
 const records=useQuery({queryKey:key,enabled:!!user,queryFn:async()=>{const rows=await getDocs(query(collection(db,"manualHazards"),where("userId","==",user!.uid)));return rows.docs.filter(r=>r.data().module==="crane-hoist-safety").map(r=>({...r.data(),id:r.id} as LiftRecord));}});
 const save=useMutation({mutationFn:async(form:HTMLFormElement)=>{if(!user)throw Error("Sign in first.");const data=new FormData(form);const value=(name:string)=>String(data.get(name)||"").trim();if(checks.some(check=>!result[check]))throw Error("Assess every inspection item.");const load=Number(value("load")),capacity=Number(value("capacity"));if(!capacity||!load||load>capacity)throw Error("Enter a planned load within the equipment rated capacity.");const failed=checks.filter(check=>result[check]==="Defect");const status=failed.length?"Remove from service":"Ready for review";await addDoc(collection(db,"manualHazards"),{module:"crane-hoist-safety",userId:user.uid,activityDescription:"Crane/hoist inspection – "+value("asset"),location:value("location"),hazardDescription:failed.length?"Inspection defects: "+failed.join(", "):"Pre-use inspection recorded",potentialConsequences:value("notes"),dateIdentified:Timestamp.fromDate(new Date()),identifiedBy:user.displayName||user.uid,liftChecks:checks.map(check=>check+": "+result[check]),liftStatus:status,liftCapacity:capacity,liftPlannedLoad:load,localReference:value("reference")});form.reset();setResult({});},onSuccess:()=>cache.invalidateQueries({queryKey:key})});
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();save.mutate(e.currentTarget)}
 return <main className="mx-auto max-w-4xl space-y-6"><h1 className="text-2xl font-semibold">Crane and Hoist Safety</h1>
 <form onSubmit={submit} className="space-y-4 rounded-xl border p-5"><h2 className="font-semibold">Pre-use inspection</h2>
 <label>Equipment ID<input name="asset" required className={field}/></label><label>Work area<input name="location" required className={field}/></label>
 <div className="grid gap-3 sm:grid-cols-2"><label>Rated capacity<input name="capacity" required type="number" min="0.01" step="any" className={field}/></label><label>Planned load (same units)<input name="load" required type="number" min="0.01" step="any" className={field}/></label></div>
 {checks.map(check=><fieldset key={check} className="rounded-lg border p-3"><legend>{check}</legend><div className="flex gap-4">{["Pass","Defect","Not applicable"].map(option=><label key={option}><input type="radio" name={check} required checked={result[check]===option} onChange={()=>setResult({...result,[check]:option})}/> {option}</label>)}</div></fieldset>)}
 <label>Defects, controls or remarks<textarea name="notes" className={field}/></label><label>Local requirement or site procedure<input name="reference" className={field}/></label>
 <Button type="submit" disabled={save.isPending || !user} loading={save.isPending} done={save.isSuccess}>Save crane inspection</Button>{save.isError&&<p role="alert">{save.error.message}</p>}
 </form><section><h2 className="font-semibold">Inspection history</h2>{records.isLoading&&<p>Loading…</p>}{records.isError&&<Button type="button" variant="outline" onClick={() => void records.refetch()} loading={records.isFetching}>Retry loading inspections</Button>}{records.data?.map(item=><article key={item.id} className="my-2 rounded-lg border p-4"><strong>{item.activityDescription}</strong><p>{item.liftStatus} · {item.location}</p><p>{item.hazardDescription}</p><ul>{item.liftChecks?.map(c=><li key={c}>{c}</li>)}</ul></article>)}</section>
 <p className="text-sm text-muted-foreground">Adapted from the Caltech Crane and Hoist Safety Program (2020). Follow equipment instructions and applicable local requirements. Defects require removal from service and qualified review.</p></main>;
}
