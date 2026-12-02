import { db } from "@/lib/supabase/client";
import type { NonConformance } from "@/lib/types";

export const capaStatuses = { open: "Open", in_progress: "In progress", verification: "Awaiting effectiveness review", closed: "Closed", cancelled: "Cancelled" };
export type CapaStatus = keyof typeof capaStatuses;
export type CapaAction = { id: string; capa_id: string; kind: "corrective" | "preventive"; description: string; assignee_id: string; due_date: string; completed_at: string | null; completion_notes: string };
export type Capa = {
 id: string; number: number; organization_id: string; audit_id: string; finding_id: string;
 source: { auditName: string; auditDate: string; scope: string; finding: NonConformance };
 title: string; severity: "Minor" | "Major" | "Critical"; status: CapaStatus; lead_id: string; reviewer_id: string | null; created_by: string;
 containment: string; root_cause: string; cause_method: string; effectiveness_plan: string; verification_due: string | null;
 closed_at: string | null; created_at: string; updated_at: string; version: number; audit_capa_actions: CapaAction[];
};
export type CapaEvidence = { id: string; name: string; notes: string; object_path: string; uploaded_by: string; created_at: string };
export type CapaEvent = { id: number; actor_id: string; event: string; note: string; detail: Record<string, unknown>; created_at: string };
export const capaEvents: Record<string,string> = { created:"CAPA created",plan:"Plan updated",add_action:"Action added",edit_action:"Action updated",remove_action:"Action removed",complete_action:"Action completed",reopen_action:"Action reopened",evidence:"Evidence attached",submit:"Verification requested",withdraw:"Verification withdrawn",close:"Effectiveness verified and CAPA closed",return:"Returned for further action",reopen:"CAPA reopened",cancel:"CAPA cancelled",comment:"Comment added" };
export const capaPath = "/sheq-audit/capa";
export function capaHref(id: string) { return capaPath + "/" + encodeURIComponent(id); }
export function todayDate(now = new Date()) {
 return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
}
export function isCapaOverdue(c: Capa, today=todayDate()) {
 return !["closed","cancelled"].includes(c.status) && (c.audit_capa_actions.some(a=>!a.completed_at && a.due_date<today) || (c.status==="verification" && !!c.verification_due && c.verification_due<today));
}
export function filterCapas(rows:Capa[], filters:{search:string;status:string;severity:string;mine:boolean;userId:string;overdue:boolean}, today=todayDate()) {
 const term=filters.search.trim().toLocaleLowerCase();
 return rows.filter(c=>(!filters.status||c.status===filters.status)&&(!filters.severity||c.severity===filters.severity)
 &&(!filters.overdue||isCapaOverdue(c,today))
 &&(!filters.mine||c.lead_id===filters.userId||c.reviewer_id===filters.userId||c.audit_capa_actions.some(a=>a.assignee_id===filters.userId))
 &&(!term||[c.title,c.source.auditName,c.source.finding.description,"CAPA-"+c.number,...c.audit_capa_actions.map(a=>a.description)].some(v=>v?.toLocaleLowerCase().includes(term))));
}
async function allRows<T>(table:string, parent?:string) {
 const result:T[]=[];
 for(let offset=0;;offset+=250) {
  let q=db.client.from(table).select(table==="audit_capas"?"*,audit_capa_actions(*)":"*").order(table==="audit_capa_history"?"id":"created_at",{ascending:false}).order("id").range(offset,offset+249);
  if(parent) q=q.eq("capa_id",parent);
  const {data,error}=await q;
  if(error)throw error;
  result.push(...data as unknown as T[]);
  if(data.length<250)return result;
 }
}
export const listCapas=()=>allRows<Capa>("audit_capas");
export async function getCapa(id:string) {
 const {data,error}=await db.client.from("audit_capas").select("*,audit_capa_actions(*)").eq("id",id).maybeSingle();
 if(error)throw error;return data as Capa|null;
}
export const listCapaEvidence=(id:string)=>allRows<CapaEvidence>("audit_capa_evidence",id);
export const listCapaHistory=(id:string)=>allRows<CapaEvent>("audit_capa_history",id);
export async function startCapa(audit:string,finding:string) {
 const {data,error}=await db.client.rpc("start_audit_capa",{source_audit:audit,source_finding:finding});
 if(error)throw error;return data as string;
}
export async function changeCapa(item:Capa,command:string,payload:Record<string,unknown>={}) {
 const {error}=await db.client.rpc("change_audit_capa",{target:item.id,expected_version:item.version,command,payload});
 if(error)throw error;
}
export const capaEvidenceTypes=["application/pdf","image/jpeg","image/png","image/webp","text/plain"];
export async function attachCapaEvidence(item:Capa,userId:string,file:File,note:string) {
 if(!capaEvidenceTypes.includes(file.type)||file.size===0||file.size>10*1024*1024)throw Error("Choose a non-empty PDF, JPEG, PNG, WebP or text file up to 10 MB.");
 const path=item.id+"/"+userId+"/"+crypto.randomUUID();
 const storage=db.client.storage.from("audit-capa-evidence");
 const {error}=await storage.upload(path,file,{contentType:file.type,upsert:false});
 if(error)throw error;
 try { await changeCapa(item,"evidence",{name:file.name.slice(0,240),object_path:path,note}); }
 catch(error) { await storage.remove([path]).catch(()=>{});throw error; }
}
export async function downloadCapaEvidence(file:CapaEvidence) {
 const {data,error}=await db.client.storage.from("audit-capa-evidence").createSignedUrl(file.object_path,60,{download:file.name});
 if(error)throw error;
 const a=document.createElement("a");a.href=data.signedUrl;a.rel="noopener";a.click();
}
export function saveText(name:string,text:string,type="text/plain") {
 const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function capaCsv(rows:Capa[],resolveName:(id:string|null)=>string=id=>id||"Unassigned") {
 const cell=(value:unknown)=>'"'+String(value??"").replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"';
 return [["Reference","Title","Audit","Severity","Status","Lead","Reviewer","Review date","Open actions","Overdue"],...rows.map(c=>["CAPA-"+c.number,c.title,c.source.auditName,c.severity,capaStatuses[c.status],resolveName(c.lead_id),resolveName(c.reviewer_id),c.verification_due,c.audit_capa_actions.filter(a=>!a.completed_at).length,isCapaOverdue(c)?"Yes":"No"])].map(row=>row.map(cell).join(",")).join("\r\n");
}
