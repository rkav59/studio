import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("settings enforce private preferences and administrator-only tenant branding", async () => {
  const db = new PGlite();
  const admin="11111111-1111-4111-8111-111111111111", member="22222222-2222-4222-8222-222222222222", outsider="33333333-3333-4333-8333-333333333333";
  const org="aaaaaaaa-0000-4000-8000-000000000000", otherOrg="bbbbbbbb-0000-4000-8000-000000000000";
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
      create table public.organizations(id uuid primary key,name text);
      create table public.profiles(id uuid primary key,organization_id uuid,role text,active boolean default true);
      create function public.current_organization() returns uuid language sql stable security definer set search_path='' as $$select organization_id from public.profiles where id=auth.uid() and active$$;
      alter table public.organizations enable row level security;
      create policy organizations_read on public.organizations for select to authenticated using(id=public.current_organization());
      grant select on public.organizations,public.profiles to authenticated;
      insert into public.organizations values('${org}','Main organisation'),('${otherOrg}','Other organisation');
      insert into public.profiles values('${admin}','${org}','admin',true),('${member}','${org}','visitor',true),('${outsider}','${otherOrg}','admin',true);`);
    const migration = readdirSync("supabase/migrations").find(f => f.endsWith("_workspace_settings.sql"));
    await db.exec(readFileSync(migration ? `supabase/migrations/${migration}` : "supabase/workspace_settings.sql", "utf8"));
    const asUser = (id: string) => db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`);
    const write = (id: string, organization: string) => db.query("insert into public.user_preferences(user_id,organization_id,preferences) values($1,$2,'{\"landingPage\":\"/she-meetings\"}') on conflict(user_id,organization_id) do update set preferences=excluded.preferences",[id,organization]);
    await asUser(member); await write(member,org); await write(member,org);
    await assert.rejects(write(admin,org)); await assert.rejects(write(member,otherOrg));
    await assert.rejects(db.query("update public.user_preferences set user_id=$1",[admin]));
    await assert.rejects(db.query("update public.user_preferences set organization_id=$1",[otherOrg]));
    assert.equal((await db.query("update public.organizations set name='Spoofed' returning id")).rows.length,0);
    await asUser(admin);
    assert.equal((await db.query("select * from public.user_preferences")).rows.length,0); // Administrators cannot read colleagues' personal choices.
    await write(admin,org);
    assert.equal((await db.query("update public.organizations set name='Updated',tagline='Safer together',logo_data_uri='data:image/png;base64,aGVsbG8=' returning id")).rows.length,1);
    await assert.rejects(db.query("update public.organizations set logo_data_uri='https://example.com/logo.svg'"));
    await assert.rejects(db.query("update public.organizations set name=''"));
    await assert.rejects(db.query("update public.organizations set id=$1",[otherOrg]));
    await asUser(outsider);
    assert.equal((await db.query("select * from public.user_preferences")).rows.length,0);
    assert.equal((await db.query("update public.organizations set name='Cross tenant' where id=$1 returning id",[org])).rows.length,0);
    await db.exec(`reset role;update public.profiles set active=false where id='${member}'`);
    await asUser(member);
    assert.equal((await db.query("select * from public.user_preferences")).rows.length,0);
    await assert.rejects(write(member,org));
    await db.exec("reset role;set role anon");
    await assert.rejects(db.query("select * from public.user_preferences"));
    await assert.rejects(db.query("update public.organizations set name='Anonymous'"));
  } finally { await db.close(); }
});
