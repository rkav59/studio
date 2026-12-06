import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fieldLabel, recordTitle, recordTypes } from "@/lib/record-presentation";
export const operationalCollections = new Set(["contractors","emergencyPlans","emergencyResources","incidents","inductionQuestions","inductionRecords","industrialHygieneSamples","jobCards","kpiStaffComplement","kpiSuggestions","kpiThresholds","kpiWorkHours","manualHazards","manualRiskAssessments","mockDrills","permitsToWork","ppeInspections","ppeIssuances","ppeItems","ppeJobRoleMatrix","ptwSupervisionRecords","riskRegisterEntries","sheMeetings","shePrograms","sheqAudits","similarExposureGroups","trainingCourses","trainingJobRoleMatrix","trainingRecords","userChecklistTemplates","wellnessPrograms"]);
export const operationalTables = new Set(["she_induction_bookings","she_induction_sessions","she_induction_guides","pre_task_risk_assessments","app_records","environmental_readings","maintenance_assets","maintenance_work_history","incident_investigations","investigation_entries","investigation_audit","mimo_incident_reports","she_notices"]);
export type RecordJob = { source_key: string; organization_id: string; source_type: string; collection: string; record_id: string; revision: string; chunk_offset: number; };
const labels: Record<string,string> = {
 incident_investigations:"Incident investigation", investigation_entries:"Investigation entry",
 investigation_audit:"Investigation history", maintenance_work_history:"Maintenance history",
 mimo_incident_reports:"Mimo incident report", she_notices:"SHE notice",
 inductionQuestions:"Induction question",inductionRecords:"Induction record",kpiWorkHours:"Work hours",kpiStaffComplement:"Staff complement",kpiSuggestions:"KPI recommendations",
};
function safeValue(value: unknown, depth=0): unknown {
 if(depth>16)return "[nested content omitted]";
 if(typeof value==="string")return value.replace(/https?:\/\/[^\s<>"']+/gi,"[link omitted]")
   .replace(/\b(?:pcsk_|sk-|dodo_live_|dodo_test_)[a-zA-Z0-9_-]{12,}/g,"[credential omitted]");
 if(Array.isArray(value))return value.map(item=>safeValue(item,depth+1));
 if(value&&typeof value==="object"){
  return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).filter(([key])=>{
   const normalized=key.replace(/[^a-z0-9]/gi,"").toLowerCase();
   return !["id","userid","ownerid","organizationid","createdby","updatedby","authorid","actorid","leadid","reviewerid","assigneeid"].includes(normalized) &&
    !/password|token|secret|credential|apikey|privatekey|medical|diagnos|clinical|attachment|sourcepath|objectpath|signedurl|email|phone|nationalid|identitynumber|dateofbirth|address/.test(normalized);
  }).map(([key,item])=>[key,safeValue(item,depth+1)]));
 }
 return value;
}
function lines(value: unknown, prefix=""): string {
 if(Array.isArray(value))return value.map((item,i)=>lines(item,prefix+(i+1)+". ")).join("\n");
 if(value&&typeof value==="object")return Object.entries(value).map(([key,item])=>lines(item,prefix+fieldLabel(key)+": ")).join("\n");
 return prefix+(value===null||value===undefined?"Not provided":typeof value==="boolean"?(value?"Yes":"No"):String(value));
}
export async function loadOperationalRecord(client: SupabaseClient, job: RecordJob, role="") {
 if(!operationalTables.has(job.source_type) || (job.source_type==="app_records"&&!operationalCollections.has(job.collection)))return null;
 let row: Record<string,unknown>|null=null;
 if(job.source_type==="app_records"){
  const response=await client.from("app_records").select("data,owner_id").eq("collection",job.collection).eq("id",job.record_id).eq("organization_id",job.organization_id).maybeSingle();
  if(response.error)throw response.error;
  row=response.data;
  if(!row&&job.collection==="incidents"&&["admin","she_officer"].includes(role)){
   const review=await client.rpc("incident_review_records",{record_id:job.record_id,page_offset:0});
   if(review.error)throw review.error;
   if(review.data?.[0])row={data:review.data[0].data};
  }
 }else{
  const key=job.source_type==="maintenance_work_history"?"job_card_id":"id";
  let query=client.from(job.source_type).select("*").eq(key,job.record_id);
  if(!["investigation_entries","investigation_audit"].includes(job.source_type))query=query.eq("organization_id",job.organization_id);
  const response=await query.maybeSingle();if(response.error)throw response.error;row=response.data;
  // Entry and audit policies also check parent investigation access; require matching tenant explicitly.
  if(row&&["investigation_entries","investigation_audit"].includes(job.source_type)){
   const parent=await client.from("incident_investigations").select("id").eq("id",row.investigation_id).eq("organization_id",job.organization_id).maybeSingle();
   if(parent.error)throw parent.error;if(!parent.data)return null;
  }
 }
 if(!row)return null;
 const original=job.source_type==="app_records"?row.data:row;
 if(!original||typeof original!=="object"||Array.isArray(original))return null;
 const data=safeValue(original) as Record<string,unknown>;
 const label=recordTypes[job.collection||job.source_type]?.label??labels[job.collection||job.source_type]??"Workspace record";
 const title=recordTitle(job.source_type==="pre_task_risk_assessments"?{...data,title:"PTA-"+String(data.number)+" � "+String(data.task_description)}:data,typeof data.incidentTitle==="string"?data.incidentTitle:label);
 return {title,data,label,category:job.collection||job.source_type,
  text:label+"\n"+title+"\nRecord reference: "+job.record_id+"\n"+lines(data),
  href:"/mimo/records/"+job.source_key,
  owner:typeof row.owner_id==="string"?row.owner_id:job.source_type==="she_induction_bookings"?String(row.requested_by??""):job.source_type==="she_induction_guides"?String(row.created_by??""):"",
  accessScope:["app_records","she_induction_bookings","she_induction_guides"].includes(job.source_type)?"owner":"workspace",
 };
}

