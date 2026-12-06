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

async function save(who: string, list: string[], id: string | null = null, version: number | null = null, badTime = false) {
  return actor(who, async () => {
    const result = await db.query<{ id: string }>(
      "select public.save_online_meeting($1,$2,'Safety committee','Review open actions',now()+interval '1 day',now()+case when $4::boolean then interval '1 hour' else interval '25 hours' end,$3::uuid[]) as id",
      [id, version, list, badTime],
    );
    return result.rows[0].id;
  });
}

async function read(who: string, id: string) {
  return actor(who, async () => (await db.query<{ title: string; cancelled_at: Date | null; version: number }>(
    "select title,cancelled_at,version from " + table + " where id=$1", [id],
  )).rows);
}

async function cancel(who: string, id: string, version: number) {
  return actor(who, () => db.query("select public.cancel_online_meeting($1,$2)", [id, version]));
}

test("only the host and active invitees can read a meeting, and the invitee cannot read the roster", async () => {
  const id = await save(host, [invitee, invitee]);
  assert.equal((await read(host, id))[0]?.title, "Safety committee");
  assert.equal((await read(invitee, id))[0]?.title, "Safety committee");
  for (const user of [sameOrg, outsider, visitor]) assert.deepEqual(await read(user, id), []);
  await assert.rejects(actor(invitee, () => db.query("select invitee_ids from " + table + " where id=$1", [id])), /permission denied/);
  const roster = (user: string) => actor(user, async () =>
    (await db.query<{ ids: string[] | null }>("select public.online_meeting_host_invitees($1) as ids", [id])).rows[0]?.ids);
  assert.deepEqual(await roster(host), [invitee]);
  assert.equal(await roster(invitee), null);
  await db.query("update public.profiles set active=false where id=$1", [invitee]);
  try { assert.deepEqual(await read(invitee, id), []); }
  finally { await db.query("update public.profiles set active=true where id=$1", [invitee]); }
});

test("membership, valid times and host-only writes are enforced in the database", async () => {
  await assert.rejects(save(host, [outsider]), /active member/);
  await assert.rejects(save(host, [visitor]), /active member/);
  await assert.rejects(save(invitee, []), /role cannot schedule/);
  await assert.rejects(save(host, [], null, null, true), /valid meeting times/);
  const candidates = await actor(host, async () =>
    (await db.query<{ id: string }>("select id from public.online_meeting_invite_candidates()")).rows.map(row => row.id).sort());
  assert.deepEqual(candidates, [invitee, sameOrg]);
  const id = await save(host, [invitee]);
  await assert.rejects(save(sameOrg, [sameOrg], id, 1), /Meeting unavailable/);
  await assert.rejects(cancel(invitee, id, 1), /Meeting unavailable/);
  await assert.rejects(cancel(sameOrg, id, 1), /Meeting unavailable/);
  await assert.rejects(actor(host, () => db.query("update " + table + " set title='Bypass' where id=$1", [id])), /permission denied/);
  await db.exec("set role anon");
  try { await assert.rejects(db.query("select title from " + table), /permission denied/); }
  finally { await db.exec("reset role"); }
});

test("rescheduling revokes removed invitations; stale edits and changes after cancellation are rejected", async () => {
  const id = await save(host, [invitee]);
  assert.equal(await save(host, [sameOrg], id, 1), id);
  assert.deepEqual(await read(invitee, id), []);
  assert.equal((await read(sameOrg, id))[0]?.version, 2);
  await assert.rejects(save(host, [], id, 1), /meeting has changed/);
  await assert.rejects(cancel(host, id, 1), /meeting has changed/);
  await cancel(host, id, 2);
  assert.ok((await read(sameOrg, id))[0]?.cancelled_at);
  await assert.rejects(save(host, [sameOrg], id, 3), /cannot be edited/);
});

test("the workspace subscription guard still applies to writes", async () => {
  await db.exec("update public.subscription_billing_control set enabled=true");
  try { await assert.rejects(save(host, []), /subscription is required/); }
  finally { await db.exec("update public.subscription_billing_control set enabled=false"); }
});

test("Teams links retain invite-only access and reject unsafe links",async()=>{
  const id = await actor(host,async()=> (await db.query<{id:string}>(
    "select public.save_teams_online_meeting(null,null,'Teams safety review','',now()+interval '1 day',now()+interval '25 hours',$1::uuid[],$2) as id",
    [[invitee],"https://teams.microsoft.com/meet/123456?p=secret"])).rows[0].id);
  const link=await actor(invitee,()=>db.query<{teams_join_url:string}>("select teams_join_url from "+table+" where id=$1",[id]));
  assert.match(link.rows[0].teams_join_url,/teams.microsoft.com/);
  assert.deepEqual(await read(sameOrg,id),[]);
  await assert.rejects(actor(invitee,()=>db.query("select teams_meeting_id from "+table+" where id=$1",[id])),/permission denied/);
  for(const url of ["javascript:alert(1)","https://teams.microsoft.com.evil.test/meet/1","https://teams.microsoft.com@evil.test/meet/1"]) {
    await assert.rejects(actor(host,()=>db.query("select public.save_teams_online_meeting($1,1,'Bad link','',now()+interval '1 day',now()+interval '25 hours',$2::uuid[],$3)",[id,[invitee],url])),/valid HTTPS Microsoft Teams/);
  }
});
test("Microsoft account credentials and OAuth state are never accessible to browser roles",async()=>{
  await assert.rejects(actor(host,()=>db.query("select * from public.microsoft_teams_connections")),/permission denied/);
  await assert.rejects(actor(host,()=>db.query("select * from public.microsoft_teams_oauth_states")),/permission denied/);
});
