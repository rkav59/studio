import {buildHubActionItems} from "../src/lib/hub-actions";
import type {UserProfile} from "../src/lib/types";
import test from "node:test";
import assert from "node:assert/strict";
import {capaCsv,filterCapas,isCapaOverdue,todayDate} from "../src/lib/audit-capa";
import type {Capa} from "../src/lib/audit-capa";
function item(status:Capa["status"]="in_progress"):Capa{return {id:"one",number:1,title:"Guard improvement",status,severity:"Major",lead_id:"lead",reviewer_id:"reviewer",source:{auditName:"Workshop audit",finding:{description:"Guard absent"}},audit_capa_actions:[{id:"action",assignee_id:"owner",due_date:"2026-01-01",completed_at:null,description:"Fit guard"}]} as Capa;}
test("overdue is derived from incomplete actions and effectiveness review, never closed or cancelled",()=>{
 assert.equal(isCapaOverdue(item(),"2026-01-02"),true);
 for(const state of ["closed","cancelled"] as const)assert.equal(isCapaOverdue(item(state),"2026-01-02"),false);
 const c=item("verification");c.audit_capa_actions[0].completed_at="2026-01-01";c.verification_due="2026-01-01";assert.equal(isCapaOverdue(c,"2026-01-02"),true);assert.equal(isCapaOverdue(c,"2026-01-01"),false);
 assert.equal(todayDate(new Date(2026,0,1)),"2026-01-01");
});
test("register filters combine status, severity, source, ownership and overdue state",()=>{
 const c=item();const f={search:"workshop",status:"in_progress",severity:"Major",mine:true,userId:"owner",overdue:true};
 assert.equal(filterCapas([c],f,"2026-01-02").length,1);
 assert.equal(filterCapas([c],{...f,userId:"stranger"},"2026-01-02").length,0);
 assert.equal(filterCapas([c],{...f,search:"no match"},"2026-01-02").length,0);
});
test("CSV export escapes quotes, newlines and spreadsheet formulas",()=>{
 const c=item();c.title=' =HYPERLINK("unsafe")';const csv=capaCsv([c]);
 assert.ok(csv.includes('"\' =HYPERLINK(""unsafe"")"'));
 assert.ok(csv.startsWith('"Reference","Title"'));
 assert.equal(csv.includes("CAPA-1"),true);
});

test("workspace reminders deep-link only to assigned CAPA actions and reviews",()=>{
 const c=item("verification");c.reviewer_id="owner";
 const data={meetings:[],drills:[],assessments:[],riskRegister:[],audits:[],permits:[],contractors:[],investigationActions:[],investigationReviews:[],capas:[c]};
 const result=buildHubActionItems(data,{id:"owner",role:"she_rep",email:"owner@test.invalid",displayName:"Owner"} as UserProfile);
 assert.equal(result.length,2);
 assert.ok(result.some(r=>r.href.endsWith("#capa-action-action")));
 assert.ok(result.some(r=>r.kind==="approval"));
 c.status="closed";assert.equal(buildHubActionItems(data,{id:"owner",role:"she_rep"} as UserProfile).length,0);
});
