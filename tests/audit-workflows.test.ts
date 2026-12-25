import assert from "node:assert/strict";
import test from "node:test";
import { classificationState, checkoutAction, recordHref, inspectionOutcome, periodRows } from "../src/lib/audit-workflows";
import { incidentMatchesFilters } from "../src/lib/audit-workflows";
import { isRecordableIncident } from "../src/lib/kpi-metrics";
import { syncIncidentItems, type PendingIncident } from "../src/lib/offline/incident-sync";
import { mergeSeenNoticeIds, unreadNoticeCount } from "../src/lib/notification-read-state";

test("operational reporting reconciles empty and three-record periods without sample figures",()=>{
  assert.equal(periodRows([], "2026-11-01","2026-11-30").length,0);
  const rows=[1,2,3].map(id=>({id,date:"2026-11-28T15:00:00Z"}));
  assert.deepEqual(periodRows([...rows,{id:4,date:"2026-12-01T00:00:00Z"}],"2026-11-01","2026-11-30").map(r=>r.id),[1,2,3]);
});
test("record selection retains the exact incident, hazard or asset identifier",()=>{
  assert.equal(recordHref("incidents","incident/2"),"/records/incidents/incident%2F2");
  assert.equal(recordHref("manualHazards","hazard-2"),"/records/manualHazards/hazard-2");
  assert.equal(recordHref("maintenance_assets","asset-2"),"/maintenance?asset=asset-2");
});
test("personal KPI drill-down excludes a colleague's record from the same period",()=>{
  const base={id:"own",userId:"officer",type:"Incident" as const,description:"Synthetic",location:"Warehouse",timestamp:"2026-11-28T12:00:00Z",region:"Site",classificationStatus:"Reviewed" as const,isRecordable:true};
  const filters={owner:"officer",from:Date.parse("2026-11-01"),to:Date.parse("2026-11-30"),unresolved:false,awaitingReview:false,recordable:true};
  assert.equal(incidentMatchesFilters(base,filters),true);
  assert.equal(incidentMatchesFilters({...base,id:"colleague",userId:"reporter"},filters),false);
});
test("billing actions distinguish delay, failure, previous trial and active subscription",()=>{
  assert.deepEqual(checkoutAction({loading:true,enabled:true}),{label:"Checking eligibility…",disabled:true});
  assert.deepEqual(checkoutAction({loading:false,enabled:true}),{label:"Eligibility unavailable",disabled:true});
  assert.equal(checkoutAction({loading:false,enabled:true,trialAvailable:false}).label,"Subscribe now");
  assert.equal(checkoutAction({loading:false,enabled:true,trialAvailable:true}).label,"Start 30-day trial");
  assert.equal(checkoutAction({loading:false,enabled:true,active:true}).label,"Manage subscription");
});
test("classification unknowns remain distinct and a reviewed record changes the KPI",()=>{
  const incident={id:"one",type:"Incident" as const,description:"Observation",location:"Warehouse",timestamp:"2026-11-28",region:"Site",classificationStatus:"Awaiting classification" as const,isRecordable:true};
  assert.equal(isRecordableIncident(incident),false);
  assert.equal(classificationState({isRecordable:false}),"Legacy classification — review required");
  assert.equal(isRecordableIncident({...incident,classificationStatus:"Reviewed"}),true);
});
test("all N/A inspections remain incomplete and defects take priority",()=>{
  assert.equal(inspectionOutcome(Array(7).fill("Not applicable")).status,"Incomplete — reviewer assessment required");
  assert.equal(inspectionOutcome(["Pass","Not applicable"],[1]).status,"Incomplete — reviewer assessment required");
  assert.equal(inspectionOutcome(["Defect","Not applicable"]).status,"Remove from service");
  assert.equal(inspectionOutcome(["Pass","Pass"],[0]).status,"Recorded — awaiting competent review");
});
test("opening one of three notices leaves two unread",()=>{
  const notices=[{id:"1"},{id:"2"},{id:"3"}];
  assert.equal(unreadNoticeCount(notices,[]),3);
  const read=mergeSeenNoticeIds([],notices.filter(n=>n.id==="2"));
  assert.equal(unreadNoticeCount(notices,read),2);
});
test("two offline reports at one location retain separate identities and sync exactly once",async()=>{
  const items:PendingIncident[]=["report-a","report-b"].map((id,index)=>({id,userId:"user",organizationId:"org",queuedAt:"2026-11-28T12:00:0"+index+"Z",payload:{userId:"user",organizationId:"org",type:"Near Miss",description:"Warehouse near miss "+index,location:"Warehouse",timestamp:"2026-11-28T12:00:0"+index+"Z",region:"Site",classificationStatus:"Awaiting classification"}}));
  const saved=new Map(),queue=new Map(items.map(i=>[i.id,i]));
  const adapter={isOnline:()=>true,currentUserId:async()=>"user",create:async(item:PendingIncident)=>{if(saved.has(item.id))throw Error("Record state conflict");saved.set(item.id,item.payload);},read:async(item:PendingIncident)=>saved.get(item.id),remove:async(id:string)=>{queue.delete(id);},markError:async()=>{throw Error("Unexpected sync failure");}};
  await syncIncidentItems(items,"user","org",{...adapter,isOnline:()=>false});assert.equal(saved.size,0);assert.equal(queue.size,2);
  await syncIncidentItems(items,"user","org",adapter);await syncIncidentItems(items,"user","org",adapter);
  assert.equal(saved.size,2);assert.equal(queue.size,0);assert.equal(saved.get("report-a").description,"Warehouse near miss 0");assert.equal(saved.get("report-b").description,"Warehouse near miss 1");
});

