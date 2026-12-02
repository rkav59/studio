import { test,before,after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync,readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
const db=new PGlite();
const alice="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",bob="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",charlie="cccccccc-cccc-4ccc-8ccc-cccccccccccc",outsider="dddddddd-dddd-4ddd-8ddd-dddddddddddd",visitor="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
async function asUser<T>(id:string,fn:()=>Promise<T>){await db.exec("set role authenticated;select set_config('request.jwt.claim.sub','"+id+"',false)");try{return await fn();}finally{await db.exec("reset role");}}
async function scalar(sql:string,params:unknown[]=[]){return (await db.query<{value:any}>(sql,params)).rows[0]?.value;}
before(async()=>{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create role authenticator; create role supabase_auth_admin;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid,oauth_client_id uuid,not_after timestamptz);
 create table auth.oauth_consents(id uuid primary key,user_id uuid,client_id uuid,revoked_at timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,storage to authenticated;grant execute on function auth.uid() to authenticated;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant select,insert,delete on storage.objects to authenticated;
 create function storage.foldername(name text) returns text[] language sql immutable as $$
   select parts[:cardinality(parts)-1] from (select string_to_array(name,'/') as parts) s
 $$;`);
  for (const migration of readdirSync("supabase/migrations").filter(name => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(`supabase/migrations/${migration}`, "utf8"));
  }

 await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'alice@test.invalid',now()),($2,'bob@test.invalid',now()),($3,'charlie@test.invalid',now()),($4,'outsider@test.invalid',now()),($5,'visitor@test.invalid',now())",[alice,bob,charlie,outsider,visitor]);
 await db.query("update public.profiles set organization_id=(select organization_id from public.profiles where id=$1),role=case when id=$2 then 'authorizer' when id=$3 then 'visitor' else 'she_rep' end where id=any($4::uuid[])",[alice,bob,visitor,[bob,charlie,visitor]]);
 await db.exec("update public.subscription_billing_control set enabled=false");
});
after(()=>db.close());
async function fixture(owner=alice){
 const audit=randomUUID(),finding=randomUUID();
 await db.query("insert into public.app_records(collection,id,owner_id,organization_id,data) select 'sheqAudits',$1,id,organization_id,$2 from public.profiles where id=$3",[audit,{auditName:"TEST ONLY safety audit",auditDate:"2026-11-01",scope:"Workshop",nonConformances:[{id:finding,description:"Missing machine guard",severity:"Major"}]},owner]);
 const id=await asUser(owner,()=>scalar("select public.start_audit_capa($1,$2) as value",[audit,finding]));
 return {id,audit,finding};
}
async function version(id:string){return scalar("select version as value from public.audit_capas where id=$1",[id]);}
async function cmd(id:string,actor:string,command:string,payload:Record<string,unknown>={}){
 const v=await version(id);return asUser(actor,()=>db.query("select public.change_audit_capa($1,$2,$3,$4)",[id,v,command,payload]));
}
async function plan(id:string,reviewer=bob,date="2020-01-01"){
 return cmd(id,alice,"plan",{title:"Restore effective guarding",lead_id:alice,reviewer_id:reviewer,containment:"Isolate the machine until guarding is restored.",root_cause:"Inspection procedure omitted guard integrity checks.",cause_method:"5 Whys",effectiveness_plan:"Observe guard integrity on subsequent inspections.",verification_due:date});
}
async function action(id:string,owner=charlie){
 await cmd(id,alice,"add_action",{kind:"corrective",description:"Install and inspect interlocked guarding",assignee_id:owner,due_date:"2020-01-01"});
 return scalar("select id as value from public.audit_capa_actions where capa_id=$1 order by id limit 1",[id]);
}
async function evidence(id:string,actor=alice){
 const path=id+"/"+actor+"/"+randomUUID();
 await asUser(actor,()=>db.query("insert into storage.objects(bucket_id,name) values('audit-capa-evidence',$1)",[path]));
 await cmd(id,actor,"evidence",{name:"Inspection.txt",object_path:path,note:"Guard inspected under controlled conditions."});
 return path;
}
async function ready(){
 const f=await fixture();await plan(f.id);const a=await action(f.id);await cmd(f.id,charlie,"complete_action",{id:a,note:"Interlocked guarding fitted and function tested."});await evidence(f.id);await cmd(f.id,alice,"submit");return f;
}
test("CAPA creation is idempotent and snapshots the exact source finding",async()=>{
 const f=await fixture();
 assert.equal(await asUser(alice,()=>scalar("select public.start_audit_capa($1,$2) as value",[f.audit,f.finding])),f.id);
 assert.equal(await scalar("select count(*)::int as value from public.audit_capas where id=$1",[f.id]),1);
 assert.equal(await scalar("select source->'finding'->>'description' as value from public.audit_capas where id=$1",[f.id]),"Missing machine guard");
 await assert.rejects(asUser(outsider,()=>scalar("select public.start_audit_capa($1,$2) as value",[f.audit,f.finding])),/unavailable/);
});
test("RLS denies other tenants, visitors, unassigned users and direct mutations",async()=>{
 const f=await fixture();
 for(const actor of [outsider,visitor,bob])assert.equal(await asUser(actor,()=>scalar("select count(*)::int as value from public.audit_capas where id=$1",[f.id])),0);
 await assert.rejects(asUser(alice,()=>db.query("update public.audit_capas set status='closed' where id=$1",[f.id])),/permission denied/);
 await assert.rejects(asUser(visitor,()=>scalar("select public.start_audit_capa($1,$2) as value",[f.audit,f.finding])),/role/);
 await db.exec("set role anon");try{await assert.rejects(db.query("select public.start_audit_capa($1,$2)",[f.audit,f.finding]),/permission denied/);}finally{await db.exec("reset role");}
});
test("assignment is validated against active tenant membership",async()=>{
 const f=await fixture();
 await assert.rejects(action(f.id,outsider),/active action owner/);
 await assert.rejects(action(f.id,visitor),/active action owner/);
 await action(f.id);
 assert.equal(await asUser(charlie,()=>scalar("select count(*)::int as value from public.audit_capas where id=$1",[f.id])),1);
 await assert.rejects(cmd(f.id,charlie,"plan",{lead_id:charlie}),/not permitted/);
});
test("stale versions reject changes atomically",async()=>{
 const f=await fixture();const v=await version(f.id);await plan(f.id);
 await assert.rejects(asUser(alice,()=>db.query("select public.change_audit_capa($1,$2,'comment',$3)",[f.id,v,{note:"stale"}])),/changed/);
 assert.equal(await scalar("select count(*)::int as value from public.audit_capa_history where capa_id=$1 and event='comment'",[f.id]),0);
});
test("submission requires plan, corrective actions, completion and objective evidence",async()=>{
 const f=await fixture();await assert.rejects(cmd(f.id,alice,"submit"),/Complete containment/);
 await plan(f.id);await assert.rejects(cmd(f.id,alice,"submit"),/corrective action/);
 const a=await action(f.id);await assert.rejects(cmd(f.id,alice,"submit"),/Complete at least/);
 await assert.rejects(cmd(f.id,charlie,"complete_action",{id:a,note:""}),/evidence/);
 await cmd(f.id,charlie,"complete_action",{id:a,note:"Guard fitted and inspected"});
 await assert.rejects(cmd(f.id,alice,"submit"),/Attach objective evidence/);
 await evidence(f.id);await cmd(f.id,alice,"submit");
 assert.equal(await scalar("select status as value from public.audit_capas where id=$1",[f.id]),"verification");
 await assert.rejects(cmd(f.id,alice,"add_action",{kind:"corrective"}),/not permitted/);
});
test("effectiveness closure requires the assigned independent reviewer and sufficient assessment",async()=>{
 const f=await ready();
 await assert.rejects(cmd(f.id,alice,"close",{note:"This assessment should not bypass the assigned reviewer."}),/not permitted/);
 await assert.rejects(cmd(f.id,bob,"close",{note:"ok"}),/at least 20/);
 await cmd(f.id,bob,"close",{note:"Guard integrity confirmed during repeat inspections; the stated effectiveness criteria were met."});
 assert.equal(await scalar("select status as value from public.audit_capas where id=$1",[f.id]),"closed");
 assert.ok(await scalar("select closed_at as value from public.audit_capas where id=$1",[f.id]));
 await assert.rejects(cmd(f.id,charlie,"complete_action",{id:randomUUID(),note:"Not permitted after closure."}),/not permitted/);
});
test("a reviewer who implemented an action cannot verify their own CAPA",async()=>{
 const f=await fixture();await plan(f.id);const a=await action(f.id,bob);
 await cmd(f.id,bob,"complete_action",{id:a,note:"Installed and checked the guard."});await evidence(f.id);await cmd(f.id,alice,"submit");
 await assert.rejects(cmd(f.id,bob,"close",{note:"I installed this guard and am attempting my own review."}),/independent reviewer/);
});
test("future effectiveness reviews cannot close prematurely and can be withdrawn",async()=>{
 const f=await fixture();await plan(f.id,bob,"2099-01-01");const a=await action(f.id);await cmd(f.id,charlie,"complete_action",{id:a,note:"Guard installed and function tested."});await evidence(f.id);await cmd(f.id,alice,"submit");
 await assert.rejects(cmd(f.id,bob,"close",{note:"Checks carried out prematurely without waiting for the review date."}),/Wait until/);
 await cmd(f.id,alice,"withdraw",{note:"Review date and criteria need adjustment."});
 assert.equal(await scalar("select status as value from public.audit_capas where id=$1",[f.id]),"in_progress");
});
test("registered evidence remains private, immutable and tied to a real upload",async()=>{
 const f=await fixture();const path=await evidence(f.id);await plan(f.id);
 assert.equal(await asUser(bob,()=>scalar("select count(*)::int as value from storage.objects where name=$1",[path])),1);
 await assert.rejects(cmd(f.id,alice,"evidence",{name:"fake.pdf",object_path:f.id+"/"+alice+"/"+randomUUID()}),/Upload evidence/);
 assert.equal(await asUser(outsider,()=>scalar("select count(*)::int as value from storage.objects where name=$1",[path])),0);
 await asUser(alice,()=>db.query("delete from storage.objects where name=$1",[path]));
 assert.equal(await scalar("select count(*)::int as value from storage.objects where name=$1",[path]),1);
 await assert.rejects(asUser(alice,()=>db.query("delete from public.audit_capa_history where capa_id=$1",[f.id])),/permission denied/);
});
test("return, cancellation and reopening retain a decision history",async()=>{
 const f=await ready();await cmd(f.id,bob,"return",{note:"Repeat sampling is needed to demonstrate that the action remains effective."});
 await cmd(f.id,alice,"cancel",{note:"Duplicate scope confirmed and cancellation authorised."});await cmd(f.id,alice,"reopen",{note:"New evidence requires this CAPA to be reopened."});
 assert.equal(await scalar("select status as value from public.audit_capas where id=$1",[f.id]),"in_progress");
 for(const event of ["return","cancel","reopen"])assert.equal(await scalar("select count(*)::int as value from public.audit_capa_history where capa_id=$1 and event=$2",[f.id,event]),1);
});
test("billing enforcement rolls back child writes as well as parent changes",async()=>{
 const f=await fixture();await db.exec("update public.subscription_billing_control set enabled=true");
 try{await assert.rejects(action(f.id),/subscription/);assert.equal(await scalar("select count(*)::int as value from public.audit_capa_actions where capa_id=$1",[f.id]),0);}
 finally{await db.exec("update public.subscription_billing_control set enabled=false");}
});

test("sole-member administrators must justify self-review explicitly",async()=>{
 const f=await fixture(outsider);
 await cmd(f.id,outsider,"plan",{title:"Solo guard improvement",lead_id:outsider,reviewer_id:outsider,containment:"Isolate the unsafe machine",root_cause:"Inspection checks did not include guarding",cause_method:"5 Whys",effectiveness_plan:"Repeat inspection checks confirm integrity",verification_due:"2020-01-01"});
 await cmd(f.id,outsider,"add_action",{kind:"corrective",description:"Restore guarding",assignee_id:outsider,due_date:"2020-01-01"});
 const a=await scalar("select id as value from public.audit_capa_actions where capa_id=$1",[f.id]);
 await cmd(f.id,outsider,"complete_action",{id:a,note:"Fitted guard and tested the machine."});await evidence(f.id,outsider);await cmd(f.id,outsider,"submit");
 await assert.rejects(cmd(f.id,outsider,"close",{note:"Inspections demonstrate lasting effectiveness of guarding."}),/independent reviewer/);
 await cmd(f.id,outsider,"close",{note:"Inspections demonstrate lasting effectiveness of guarding.",self_review_reason:"This workspace has one active practitioner; repeat checks were recorded against objective criteria."});
 assert.equal(await scalar("select status as value from public.audit_capas where id=$1",[f.id]),"closed");
});

test("retention cleanup removes CAPA actions, history and evidence without leaving orphan uploads",async()=>{
 const owner=randomUUID();
 await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'retention@test.invalid',now())",[owner]);
 const f=await fixture(owner);
 await cmd(f.id,owner,"add_action",{kind:"corrective",description:"Replace guard",assignee_id:owner,due_date:"2020-01-01"});
 const path=await evidence(f.id,owner);
 await assert.rejects(db.query("delete from public.audit_capas where id=$1",[f.id]),/retained/);
 await db.query("insert into public.organization_subscriptions(organization_id,status,retain_until) select organization_id::text,'expired',now()-interval '1 day' from public.profiles where id=$1",[owner]);
 await db.exec("select public.purge_expired_subscription_data()");
 assert.equal(await scalar("select count(*)::int as value from public.audit_capas where id=$1",[f.id]),0);
 for(const table of ["audit_capa_actions","audit_capa_evidence","audit_capa_history"])assert.equal(await scalar("select count(*)::int as value from public."+table+" where capa_id=$1",[f.id]),0);
 assert.equal(await scalar("select count(*)::int as value from storage.objects where name=$1",[path]),0);
});
