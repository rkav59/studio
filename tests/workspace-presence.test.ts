import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("workspace presence enforces tenant isolation, session cleanup and expiry", async () => {
  const db = new PGlite();
  const alice = "11111111-1111-4111-8111-111111111111";
  const bob = "22222222-2222-4222-8222-222222222222";
  const outsider = "33333333-3333-4333-8333-333333333333";
  const tab1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const tab2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      create table public.profiles(id uuid primary key,organization_id uuid,display_name text,role text,active boolean default true);
      create function public.current_organization() returns uuid language sql stable security definer set search_path='' as $$select organization_id from public.profiles where id=auth.uid() and active$$;
      insert into public.profiles values
      ('${alice}','aaaaaaaa-0000-4000-8000-000000000000','Alice','admin',true),
      ('${bob}','aaaaaaaa-0000-4000-8000-000000000000','Bob','visitor',true),
      ('${outsider}','bbbbbbbb-0000-4000-8000-000000000000','Other tenant','admin',true);`);
    await db.exec(readFileSync("supabase/migrations/20261117114601_workspace_presence.sql", "utf8"));
    const asUser = async (id: string) => db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`);
    const beat = async (session: string, connected = true) => db.query("select public.workspace_heartbeat($1,$2)", [session, connected]);
    const members = async () => (await db.query<{ id: string; online: boolean }>("select * from public.workspace_members()")).rows;
    await asUser(alice);
    await beat(tab1); await beat(tab2); await beat(tab1); // upsert is safe
    assert.deepEqual((await members()).map(m => m.id).sort(), [alice, bob]);
    assert.equal((await members()).find(m => m.id === alice)?.online, true);
    await beat(tab1, false);
    assert.equal((await members()).find(m => m.id === alice)?.online, true);
    await beat(tab2, false);
    assert.equal((await members()).find(m => m.id === alice)?.online, false);
    await assert.rejects(db.query("select * from public.workspace_presence"));
    await assert.rejects(db.query("insert into public.workspace_presence(user_id,session_id) values($1,$2)", [bob, tab1]));
    await beat(tab1);
    await asUser(outsider);
    assert.deepEqual((await members()).map(m => m.id), [outsider]);
    await beat(tab1, false); // Cannot disconnect Alice's session using the same ID.
    await asUser(alice);
    assert.equal((await members()).find(m => m.id === alice)?.online, true);
    await db.exec("reset role; update public.workspace_presence set seen_at=now()-interval '2 minutes'");
    await asUser(bob);
    assert.equal((await members()).find(m => m.id === alice)?.online, false);
    await db.exec(`reset role; update public.profiles set active=false where id='${alice}'`);
    await asUser(alice);
    await assert.rejects(beat(tab1));
    assert.equal((await members()).length, 0);
    await db.exec("reset role;set role anon");
    await assert.rejects(members());
    await assert.rejects(beat(tab1));
  } finally { await db.close(); }
});
