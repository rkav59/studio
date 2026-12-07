import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
async function asUser<T>(id: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id ?? ""]);
  try { return await fn(); } finally { await db.exec("reset role"); }
}
async function user(email: string, confirmed = true) {
  const result = await db.query<{ id: string }>("insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),$1,case when $2 then now() end) returning id", [email, confirmed]);
  return result.rows[0].id;
}
async function invite(owner: string, recipient: string, role = "she_rep") {
  const result = await asUser(owner, () => db.query<{ token: string }>("select public.create_invitation($1,$2) token", [recipient, role]));
  return result.rows[0].token;
}
const accept = (id: string | null, token: string | null) => asUser(id, () => db.query("select public.accept_invitation($1)", [token]));
const profile = async (id: string) => (await db.query<{ organization_id: string; role: string }>("select organization_id,role from public.profiles where id=$1", [id])).rows[0];

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,storage to authenticated;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$select string_to_array(name,'/')$$;`);
  await db.exec(readFileSync("supabase/migrations/20261110142500_supabase_backend.sql", "utf8"));
  // Reproduce the live regression: only service_role may call the invoker RPC.
  await db.exec("alter function public.accept_invitation(text) security invoker; revoke all on function public.accept_invitation(text) from authenticated; grant execute on function public.accept_invitation(text) to service_role");
  await assert.rejects(accept(null, "invalid"), /permission denied for function accept_invitation/);
  const migration = process.env.INVITATION_MIGRATION ?? `supabase/migrations/${readdirSync('supabase/migrations').find(name => name.endsWith('_restore_invitation_acceptance.sql'))}`;
  await db.exec(readFileSync(migration, "utf8"));
});
after(() => db.close());

test("acceptance RPC restores authenticated access without granting anonymous or table access", async () => {
  const acl = (await db.query<{ signed_in: boolean; anonymous: boolean; elevated: boolean }>("select has_function_privilege('authenticated','public.accept_invitation(text)','execute') signed_in,has_function_privilege('anon','public.accept_invitation(text)','execute') anonymous,(select prosecdef from pg_proc where oid='public.accept_invitation(text)'::regprocedure) elevated")).rows[0];
  assert.deepEqual(acl, { signed_in: true, anonymous: false, elevated: false });
  await db.exec("set role anon");
  try {
    await assert.rejects(db.query("select public.accept_invitation('invalid')"), /permission denied/);
    await assert.rejects(db.query("select private.accept_organization_invitation('invalid')"), /permission denied/);
  } finally { await db.exec("reset role"); }
  await asUser(null, async () => {
    await assert.rejects(db.query("select * from auth.users"), /permission denied/);
    await assert.rejects(db.query("select * from public.organization_invitations"), /permission denied/);
    await assert.rejects(db.query("update public.profiles set role='admin'"), /permission denied/);
  });
});

test("verified recipient joins the inviting organisation with the assigned role, exactly once", async () => {
  const owner = await user("owner@example.com"), recipient = await user("recipient@example.com"), other = await user("other@example.com");
  const token = await invite(owner, "recipient@example.com", "she_officer");
  const original = await profile(recipient);
  await assert.rejects(accept(other, token), /invalid, expired, or belongs to another email/);
  assert.deepEqual(await profile(recipient), original);
  await accept(recipient, token);
  assert.deepEqual(await profile(recipient), { organization_id: (await profile(owner)).organization_id, role: "she_officer" });
  await assert.rejects(accept(recipient, token), /invalid, expired, or belongs to another email/);
  assert.equal((await db.query<{ used: boolean }>("select accepted_at is not null used from public.organization_invitations where email='recipient@example.com'")).rows[0].used, true);
});

test("missing identity, unverified email, inactive profile and invalid or expired links are denied", async () => {
  const owner = await user("second-owner@example.com"), pending = await user("pending@example.com", false), inactive = await user("inactive@example.com"), expired = await user("expired@example.com");
  const pendingToken = await invite(owner, "pending@example.com"), inactiveToken = await invite(owner, "inactive@example.com"), expiredToken = await invite(owner, "expired@example.com");
  await db.query("update public.profiles set active=false where id=$1", [inactive]);
  await db.exec("update public.organization_invitations set expires_at=now()-interval '1 day' where email='expired@example.com'");
  await assert.rejects(accept(null, pendingToken), /verified email/);
  await assert.rejects(accept(pending, pendingToken), /verified email/);
  await assert.rejects(accept(inactive, inactiveToken), /verified email/);
  await assert.rejects(accept(expired, expiredToken), /invalid, expired/);
  await assert.rejects(accept(owner, "not-a-token"), /invalid, expired/);
  await assert.rejects(accept(owner, null), /invalid, expired/);
});

test("acceptance preserves the restriction on leaving an organisation with records or colleagues", async () => {
  const owner = await user("third-owner@example.com"), records = await user("records@example.com"), team = await user("team@example.com"), colleague = await user("colleague@example.com");
  await asUser(records, () => db.query("select public.write_record('incidents','existing','{}','create')"));
  await db.query("update public.profiles set organization_id=$1 where id=$2", [(await profile(team)).organization_id, colleague]);
  for (const [id, email] of [[records, "records@example.com"], [team, "team@example.com"]]) {
    const original = await profile(id), token = await invite(owner, email);
    await assert.rejects(accept(id, token), /records or colleagues/);
    assert.deepEqual(await profile(id), original);
    assert.equal((await db.query<{ used: boolean }>("select accepted_at is not null used from public.organization_invitations where email=$1", [email])).rows[0].used, false);
  }
});

