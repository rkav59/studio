import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { craneChecklists, craneCsv, craneOutcome, csvCell, type CraneInspection, type EquipmentClass } from "../src/lib/crane-inspections";

const org = "aaaaaaaa-0000-4000-8000-000000000000", otherOrg = "bbbbbbbb-0000-4000-8000-000000000000";
const admin = "11111111-1111-4111-8111-111111111111", member = "22222222-2222-4222-8222-222222222222", outsider = "33333333-3333-4333-8333-333333333333", visitor = "44444444-4444-4444-8444-444444444444";
const answers = (c: EquipmentClass = "Overhead crane") => craneChecklists[c].map(check => ({ ...check, result: "Pass" as const, detail: "" }));
function input(c: EquipmentClass = "Overhead crane") {
  return { equipmentId: "CR-001", equipmentClass: c, location: "Workshop", inspectedAt: "2026-01-01T08:00:00Z", capacity: 1000, plannedLoad: 500, riggingWeight: 20, unit: "kg", competencyReference: "OP-100", procedureReference: "LIFT-01", configuration: "Outriggers fully extended", operatingRadius: "8 m", boomLength: "20 m", loadChartReference: "Chart A", remarks: "Inspect before work", isolationDetails: "Isolated and tagged; no lifting", checks: answers(c) };
}

test("class-specific checklists and over-capacity findings preserve safe outcomes", () => {
  assert.ok(craneChecklists["Mobile crane"].some(c => c.id === "ground"));
  assert.ok(!craneChecklists.Hoist.some(c => c.id === "ground"));
  assert.equal(craneOutcome(answers(), 1000, 990, 20), "Prohibited");
  assert.equal(craneOutcome(answers(), 1000, 980, 20), "Awaiting review");
  assert.equal(craneOutcome(answers().map(c => c.id === "controls" ? { ...c, result: "Not applicable", detail: "Missing" } : c), 1000, 500, 0), "Incomplete");
  assert.throws(() => craneOutcome(answers(), -1, 1, 0));
  assert.throws(() => craneOutcome(answers(), Infinity, 1, 0));
  assert.throws(() => craneOutcome(answers(), 1000, 1, -1));
});

test("CSV preserves inspection and review evidence and escapes spreadsheet formulas", () => {
  const data = { ...input(), checklistVersion: 2, inspectorName: "Inspector", status: "Reviewed", overCapacity: false, repairDetails: "Brake repaired", reinspectionId: "followup", history: [{ action: "Reviewed", actor: "Reviewer", at: "2026-01-01T09:00:00Z" }] };
  const row = { id: "record-1", organization_id: org, inspector_id: admin, created_at: "2026-01-01T08:01:00Z", version: 2, status: "Reviewed", data } as CraneInspection;
  const csv = craneCsv([row], [{ id: "old", activityDescription: "Legacy", dateIdentified: "2025-01-01T08:00:00Z", liftChecks: ["Brakes: Defect"], potentialConsequences: "Brake failure", localReference: "OLD-01" }]);
  for (const value of ["Workshop", "2026-01-01T08:00:00Z", "Inspector", "Reviewer", "LIFT-01", "OP-100", "Brake repaired", "followup", "Brake failure", "OLD-01", "Brakes: Defect"]) assert.ok(csv.includes(value), value);
  assert.equal(csvCell(" =HYPERLINK(1)"), '" \'=HYPERLINK(1)"');
  assert.equal(csvCell('a,"b"\nc'), '"a,""b""\nc"');
  assert.ok(csv.startsWith("\uFEFF"));
});

test("database enforces tenant permissions, immutable evidence, safe review and repair/reinspection", async () => {
  const db = new PGlite();
  let sequence = 0;
  const id = () => `50000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`;
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
      create table public.organizations(id uuid primary key);
      create table public.profiles(id uuid primary key,organization_id uuid,role text,active boolean default true,display_name text,email text);
      grant select on public.profiles to authenticated;
      create table public.app_records(collection text,id text,owner_id uuid,organization_id uuid,data jsonb,created_at timestamptz default now(),updated_at timestamptz default now(),primary key(collection,id));
      create function public.enforce_subscription_record_writes() returns trigger language plpgsql as $$begin return new;end$$;
      insert into public.organizations values('${org}'),('${otherOrg}');
      insert into public.profiles values('${admin}','${org}','admin',true,'Admin','admin@example.invalid'),('${member}','${org}','she_rep',true,'Operator','operator@example.invalid'),('${outsider}','${otherOrg}','admin',true,'Other','other@example.invalid'),('${visitor}','${org}','visitor',true,'Visitor','visitor@example.invalid');`);
    await db.exec(readFileSync("supabase/migrations/20261206150000_crane_hoist_inspection_workflow.sql", "utf8"));
    const actor = async (user: string) => { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]); await db.exec("set role authenticated"); };
    const save = async (data: unknown = input(), recordId = id()) => { await db.query("select public.save_crane_hoist_inspection($1,$2::jsonb)", [recordId, JSON.stringify(data)]); return recordId; };
    const review = (recordId: string, version: number, decision = "accept", reinspection: string | null = null, comments = "Evidence reviewed / defect corrected") => db.query("select public.review_crane_hoist_inspection($1,$2,$3,$4,'COMP-01',$5)", [recordId, version, decision, comments, reinspection]);
    const read = async (recordId: string) => (await db.query<CraneInspection>("select * from public.crane_hoist_inspections where id=$1", [recordId])).rows[0];
    await actor(member); await assert.rejects(save(), /permission/);
    await assert.rejects(db.query("insert into public.crane_hoist_inspections(id,organization_id,inspector_id,status,data) values($1,$2,$3,'Reviewed','{}')", [id(), org, member]), /permission denied/);
    await actor(admin);
    await db.query("select public.assign_crane_hoist_permission($1,true,false,array['Hoist'],'OP-01')", [member]);
    await actor(member); await assert.rejects(save(input()), /permission/);
    const hoist = await save(input("Hoist")); await assert.rejects(review(hoist, 1), /permission/);
    await actor(admin);
    for (const equipmentClass of ["Overhead crane", "Mobile crane", "Hoist"] as const) {
      const result = await db.query<{ checks: unknown }>("select public.crane_hoist_checklist($1) as checks", [equipmentClass]);
      assert.deepEqual(result.rows[0].checks, craneChecklists[equipmentClass]);
    }
    await assert.rejects(save({ ...input(), capacity: -1 }));
    await assert.rejects(save({ ...input(), capacity: "Infinity" }));
    await assert.rejects(save({ ...input(), inspectedAt: "2099-01-01" }));
    await assert.rejects(save({ ...input(), checks: [] }));
    await assert.rejects(save({ ...input(), checks: [...answers().slice(1), answers()[1]] }));
    await assert.rejects(save({ ...input(), checks: answers().map(c => ({ ...c, result: "Unknown" })) }));
    await assert.rejects(save({ ...input("Mobile crane"), configuration: "" }));
    await assert.rejects(save({ ...input(), plannedLoad: 1100, isolationDetails: "" }));
    await assert.rejects(save({ ...input(), checks: answers().map((c, i) => i === 0 ? { ...c, result: "Defect" } : c) }));
    const failed = await save({ ...input(), plannedLoad: 1100, status: "Reviewed" });
    assert.equal((await read(failed)).status, "Prohibited");
    await assert.rejects(review(failed, 1), /not allowed/);
    const incomplete = await save({ ...input(), checks: answers().map((c, i) => i === 0 ? { ...c, result: "Not applicable", detail: "Marking absent" } : c) });
    assert.equal((await read(incomplete)).status, "Incomplete");
    await assert.rejects(review(incomplete, 1), /not allowed/);
    const passed = await save();
    assert.equal((await read(passed)).status, "Awaiting review");
    await review(passed, 1);
    await assert.rejects(review(passed, 1), /changed/);
    const before = await read(failed);
    await db.exec("reset role");
    await assert.rejects(db.query("update public.app_records set data=jsonb_set(data,'{status}','\"Reviewed\"') where id=$1", [failed]), /immutable/);
    await assert.rejects(db.query("insert into public.app_records(collection,id,owner_id,organization_id,data) values('manualHazards',$1,$2,$3,'{\"module\":\"crane-hoist-safety-v2\",\"status\":\"Reviewed\"}')", [id(), admin, org]), /inspection workflow/);
    await actor(admin);
    await save({ ...input(), plannedLoad: 1100, status: "Reviewed" }, failed);
    await assert.rejects(save({ ...input(), equipmentId: "Spoofed" }, failed), /different saved evidence/);
    assert.deepEqual(await read(failed), before, "lost-response retry returns saved evidence without rewriting it");
    await assert.rejects(review(failed, 1, "resolve", hoist), /later, reviewed reinspection/);
    await assert.rejects(review(failed, 1, "resolve", passed, ""), /comments/);
    await review(failed, 1, "resolve", passed);
    const resolved = await read(failed);
    assert.equal(resolved.status, "Resolved by reinspection");
    assert.equal(resolved.data.overCapacity, true, "original failed finding remains recorded");
    assert.equal(resolved.data.reinspectionId, passed);
    assert.equal(resolved.data.history.length, 2);
    const rejectId = await save(); await review(rejectId, 1, "reject");
    assert.equal((await read(rejectId)).status, "Rejected");
    await assert.rejects(review(rejectId, 2, "accept"), /not allowed/);
    await actor(outsider);
    assert.equal((await db.query("select * from public.crane_hoist_inspections")).rows.length, 0);
    await assert.rejects(review(passed, 2), /unavailable/);
    await assert.rejects(save(input(), passed), /unavailable/);
    await assert.rejects(db.query("select public.assign_crane_hoist_permission($1,true,true,array['Hoist'],'X')", [member]), /active member/);
    await actor(visitor); await assert.rejects(save(), /role/);
    assert.equal((await db.query("select * from public.crane_hoist_inspections")).rows.length, 0);
    await actor(admin);
    await db.query("select public.assign_crane_hoist_permission($1,false,false,array['Hoist'],'Revoked')", [member]);
    await actor(member); await assert.rejects(save(input("Hoist")), /permission/);
    await db.exec(`reset role;update public.profiles set active=false where id='${admin}'`);
    await actor(admin); await assert.rejects(save(), /role/);
    await db.exec("reset role;set role anon");
    await assert.rejects(save());
    await assert.rejects(db.query("select * from public.crane_hoist_inspections"));
  } finally { await db.close(); }
});
