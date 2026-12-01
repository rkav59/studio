import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("MCP role isolates owners and tenants, excludes clinical records, and cannot mutate through tables or privileged RPCs", async () => {
  const db = new PGlite();
  const session="33333333-3333-4333-8333-333333333333", client="44444444-4444-4444-8444-444444444444";
  const user="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222",org="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",otherOrg="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
  try {
    await db.exec(`create role authenticated;create role anon;create role authenticator;create role supabase_auth_admin;create schema auth;
      create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
      create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
      create table auth.sessions(id uuid,user_id uuid,oauth_client_id uuid,not_after timestamptz);create table auth.oauth_consents(id uuid,user_id uuid,client_id uuid,revoked_at timestamptz);
      create table public.profiles(id uuid,organization_id uuid,role text,active boolean,email text);
      create table public.app_records(id text,collection text,owner_id uuid,organization_id uuid,data jsonb,updated_at timestamptz default now());
      alter table public.profiles enable row level security;alter table public.app_records enable row level security;
      create function public.current_organization() returns uuid language sql stable security definer set search_path='' as $$select organization_id from public.profiles where id=auth.uid() and active$$;
      create function public.write_record(text,text,jsonb,text) returns void language plpgsql security definer as $$begin raise exception 'must not be reached';end$$;
      revoke all on function public.current_organization(), public.write_record(text,text,jsonb,text) from public;
      grant execute on function public.write_record(text,text,jsonb,text) to authenticated;
      insert into public.profiles values('${user}','${org}','admin',true,'private@example.com'),('${other}','${org}','she_officer',true,'other@example.com');
      insert into public.app_records(id,collection,owner_id,organization_id,data) values
        ('mine','incidents','${user}','${org}','{"description":"spill"}'),('colleague','incidents','${other}','${org}','{}'),
        ('cross-tenant','incidents','${user}','${otherOrg}','{}'),('clinical','medicalTestRecords','${user}','${org}','{}');`);
    await db.query("insert into auth.sessions values($1,$2,$3,null)",[session,user,client]);
    await db.query("insert into auth.oauth_consents values($1,$2,$3,null)",[session,user,client]);
    const files=readdirSync("supabase/migrations");
    for(const suffix of ["_external_assistant_mcp_access.sql","_mcp_claim_identity.sql","_mcp_revocation_check.sql"])await db.exec(readFileSync("supabase/migrations/"+files.find(f=>f.endsWith(suffix)),"utf8"));
    await db.exec(`select set_config('request.jwt.claims','{"sub":"${user}","role":"sheiq_mcp_reader","client_id":"${client}","session_id":"${session}"}',false);set role sheiq_mcp_reader;`);
    assert.deepEqual((await db.query<{id:string}>("select id from public.app_records")).rows.map(r=>r.id),["mine"]);
    assert.equal((await db.query("select * from public.mcp_search_records('spill')")).rows.length,1);
    await assert.rejects(db.query("select email from public.profiles"));
    await assert.rejects(db.query("delete from public.app_records"));
    await assert.rejects(db.query("insert into public.app_records(id)values('bad')"));
    await assert.rejects(db.query("select public.write_record('incidents','mine','{}','update')"));
    await db.exec(`reset role;update public.profiles set active=false where id='${user}';set role sheiq_mcp_reader;`);
    assert.equal((await db.query("select * from public.app_records")).rows.length,0);
    await db.exec("reset role");
    await db.query("update public.profiles set active=true where id=$1",[user]);
    await db.exec("update auth.oauth_consents set revoked_at=now();set role sheiq_mcp_reader");
    assert.equal((await db.query("select * from public.app_records")).rows.length,0);
    await db.exec("reset role");
    const input={claims:{sub:user,role:"authenticated",aud:"authenticated",user_metadata:{role:"admin"}}};
    const native=await db.query<{value:typeof input}>("select public.mcp_access_token_hook($1::jsonb) as value",[JSON.stringify(input)]);assert.deepEqual(native.rows[0].value,input);
    const delegated=await db.query<{value:any}>("select public.mcp_access_token_hook($1::jsonb) as value",[JSON.stringify({claims:{...input.claims,client_id:"assistant"}})]);assert.equal(delegated.rows[0].value.claims.role,"sheiq_mcp_reader");assert.equal(delegated.rows[0].value.claims.aud,"https://sheiqpro.com/mcp");assert.equal(delegated.rows[0].value.claims.user_metadata,undefined);
    await db.exec(readFileSync("supabase/migrations/20261201100000_retire_external_assistants.sql","utf8"));
    const retired=await db.query<{member:boolean,read:boolean}>("select pg_has_role('authenticator','sheiq_mcp_reader','MEMBER') as member,has_table_privilege('sheiq_mcp_reader','public.app_records','SELECT') as read");
    assert.equal(retired.rows[0].member,false);assert.equal(retired.rows[0].read,false);
    await assert.rejects(db.query("select public.mcp_access_token_hook($1::jsonb)",[JSON.stringify({claims:{...input.claims,client_id:"assistant"}})]),/disabled/);
    assert.deepEqual((await db.query<{value:typeof input}>("select public.mcp_access_token_hook($1::jsonb) as value",[JSON.stringify(input)])).rows[0].value,input);
  } finally { await db.close(); }
});
