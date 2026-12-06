import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const host = "a0000000-0000-4000-8000-000000000001";
const invitee = "a0000000-0000-4000-8000-000000000002";
const sameOrg = "a0000000-0000-4000-8000-000000000003";
const outsider = "a0000000-0000-4000-8000-000000000004";
const visitor = "a0000000-0000-4000-8000-000000000005";
const table = "public.online_meeting_schedules";

async function actor<T>(id: string, fn: () => Promise<T>): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec("set role authenticated");
  try { return await fn(); } finally { await db.exec("reset role"); }
}

before(async () => {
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

  await db.query("insert into auth.users(id,email,email_confirmed_at) select id,id::text||'@example.invalid',now() from unnest($1::uuid[]) as input(id)", [[host, invitee, sameOrg, outsider, visitor]]);
  await db.query(
    "update public.profiles set organization_id=(select organization_id from public.profiles where id=$1), role=case when id=$2 then 'visitor' when id=$3 then 'authorizer' when id=$1 then 'she_rep' else 'admin' end where id=any($4::uuid[])",
    [host, visitor, invitee, [host, invitee, sameOrg, visitor]],
  );
  await db.exec("update public.subscription_billing_control set enabled=false");
});
after(() => db.close());


const makeInput=()=>({
 taskAt:"2026-12-06T07:30:00Z",taskDescription:"Repair conveyor guard",responsibleName:"Rapport",
 supervisorId:invitee,hazards:[{hazard:"Moving equipment",risk:"Entanglement",controls:"Isolate, lock out and verify zero energy"}],
 team:[{name:"Team member one"},{name:"Team member two"}],permitRequired:true,permitNumber:"PTW-123",jobCardDone:true,jobCardNumber:"JC-456"
});
const nextId=()=>crypto.randomUUID();
async function savePta(id=nextId(),input:Record<string,unknown>=makeInput(),version:number|null=null,who=host){
 return actor(who,async()=> (await db.query<{id:string}>("select public.save_pre_task_assessment($1,$2,$3::jsonb) as id",[id,version,JSON.stringify(input)])).rows[0].id);
}
async function pta(id:string,who=host){
 return actor(who,async()=>(await db.query<any>("select * from public.pre_task_risk_assessments where id=$1",[id])).rows[0]);
}
async function act(id:string,action:string,who=host,member:string|null=null,note="",version?:number){
 const current=await pta(id,who);
 return actor(who,()=>db.query("select public.pre_task_action($1,$2,$3,$4,$5)",[id,version??current.version,action,member,note]));
}
async function approved(){
 const id=await savePta();await act(id,"submit");await act(id,"verify",invitee);await act(id,"authorize",sameOrg);return id;
}
test("the complete online record preserves task fields and ignores forged attendance or authorization",async()=>{
 const input={...makeInput(),status:"authorized",authorized_by:host,team:[{name:"A",signInAt:"2000-01-01T00:00:00Z"}]};
 const id=await savePta(nextId(),input);const record=await pta(id);
 assert.equal(record.status,"draft");assert.equal(record.authorized_by,null);assert.equal(record.team[0].signInAt,null);
 assert.equal(record.permit_number,"PTW-123");assert.equal(record.job_card_number,"JC-456");
 assert.equal(record.hazards[0].risk,"Entanglement");assert.equal(record.history[0].action,"Created");
 const queue=await db.query("select source_key from public.mimo_record_index_queue where source_type='pre_task_risk_assessments' and record_id=$1",[id]);
 assert.equal(queue.rows.length,1);
});
test("tenant reads and all direct workflow writes are protected",async()=>{
 const id=await savePta();assert.equal(await pta(id,outsider),undefined);assert.equal(await pta(id,visitor),undefined);
 await assert.rejects(actor(host,()=>db.query("update public.pre_task_risk_assessments set status='authorized' where id=$1",[id])),/permission denied/);
 await assert.rejects(savePta(id,makeInput(),1,outsider),/unavailable/);
 await assert.rejects(savePta(nextId(),makeInput(),null,visitor),/role cannot/);
});
test("required corresponding risks, controls, permits, job cards and team names are validated by the database",async()=>{
 for(const patch of [{hazards:[{hazard:"Moving equipment",risk:"",controls:"Lock out"}]},{permitNumber:""},{jobCardNumber:""},{team:[]},{team:[{name:""}]},{supervisorId:outsider}]){
  await assert.rejects(savePta(nextId(),{...makeInput(),...patch}));
 }
});
test("only the nominated supervisor can verify and only SHE or admin can authorize",async()=>{
 const id=await savePta();await assert.rejects(act(id,"authorize",sameOrg),/requires supervisor/);
 await act(id,"submit");await assert.rejects(act(id,"verify",host),/nominated supervisor/);
 await act(id,"verify",invitee);await assert.rejects(act(id,"authorize",host),/SHE or admin/);
 await act(id,"authorize",sameOrg);const record=await pta(id);
 assert.equal(record.supervisor_verified_by,invitee);assert.equal(record.authorized_by,sameOrg);
 assert.ok(record.supervisor_verified_at);assert.ok(record.authorized_at);
});
test("team sign-in and sign-out require authorization, preserve ordering and server-generated recorder history",async()=>{
 const id=await savePta();let record=await pta(id);
 await assert.rejects(act(id,"sign_in",host,record.team[0].id),/authorization/);
 await act(id,"submit");await act(id,"verify",invitee);await act(id,"authorize",sameOrg);
 record=await pta(id);await assert.rejects(act(id,"sign_out",host,record.team[0].id),/sign in once/);
 await assert.rejects(act(id,"sign_in",visitor,record.team[0].id));
 for(const member of record.team)await act(id,"sign_in",host,member.id);
 assert.equal((await pta(id)).status,"in_progress");
 await assert.rejects(act(id,"sign_in",host,record.team[0].id),/already signed/);
 await assert.rejects(act(id,"revise",sameOrg,null,"Change controls"),/cannot be returned/);
 await assert.rejects(act(id,"cancel",host,null,"Stop task"),/Sign out every/);
 for(const member of record.team)await act(id,"sign_out",host,member.id);
 record=await pta(id);assert.equal(record.status,"completed");
 assert.ok(record.team.every((member:any)=>member.signInAt&&member.signOutAt&&member.signInRecordedBy&&member.signOutRecordedBy));
});
test("revision clears previous approval and concurrent stale actions are rejected",async()=>{
 const id=await approved();const before=await pta(id);
 await assert.rejects(act(id,"revise",host,null,"Changed"),/cannot be returned/);
 await assert.rejects(act(id,"revise",sameOrg,null,""),/reason/);
 await act(id,"revise",sameOrg,null,"Changed conditions");
 const current=await pta(id);assert.equal(current.status,"draft");assert.equal(current.authorized_at,null);assert.equal(current.supervisor_verified_at,null);
 await assert.rejects(act(id,"submit",host,null,"",before.version),/changed/);
});
test("a lost create response can be retried without duplicating or overwriting an assessment",async()=>{
 const id=nextId();await savePta(id);await savePta(id,{...makeInput(),taskDescription:"Must not overwrite"});
 const record=await pta(id);assert.equal(record.task_description,"Repair conveyor guard");assert.equal(record.version,1);
});
test("register search finds records by permit or task and never crosses workspaces",async()=>{
 const id=await savePta();const results=await actor(host,()=>db.query<{id:string}>("select id from public.search_pre_task_assessments('PTW-123')"));
 assert.ok(results.rows.some(row=>row.id===id));
 const other=await actor(outsider,()=>db.query("select id from public.search_pre_task_assessments('PTW-123')"));
 assert.equal(other.rows.length,0);
});
test("subscription write enforcement still protects pre-task records",async()=>{
 await db.exec("update public.subscription_billing_control set enabled=true");
 try{await assert.rejects(savePta(),/subscription is required/);}finally{await db.exec("update public.subscription_billing_control set enabled=false");}
});
