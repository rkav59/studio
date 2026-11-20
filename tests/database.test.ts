import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const charlie = "33333333-3333-4333-8333-333333333333";
async function asUser<T>(id: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub','${id}',false);`,
  );
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
async function scalar(sql: string, params: any[] = []) {
  return (await db.query<any>(sql, params)).rows[0]?.value;
}
before(async () => {
  await db.exec(`create role anon; create role authenticated;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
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
  await db.query(
    `insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values ($1,'alice@example.com','{"displayName":"Alice","role":"visitor"}',now()),($2,'bob@example.com','{}',now()),($3,'charlie@example.com','{}',now())`,
    [alice, bob, charlie],
  );
});
after(() => db.close());
test("signup creates organisation/profile and ignores role metadata", async () => {
  const rows = await db.query<any>("select * from public.profiles");
  assert.equal(rows.rows.length, 3);
  assert.equal(new Set(rows.rows.map((p) => p.organization_id)).size, 3);
  assert.equal(rows.rows.find((p) => p.id === alice)?.role, "admin");
});
test("unauthenticated RPC and table access are denied", async () => {
  await db.exec("set role anon");
  try {
    await assert.rejects(
      db.query("select public.read_record('incidents','a')"),
    );
    await assert.rejects(db.query("select * from public.app_records"));
    await assert.rejects(db.query("select * from public.incident_investigations"), /permission denied/);
    await assert.rejects(db.query("select public.start_incident_investigation('a','Case')"), /permission denied/);
  } finally {
    await db.exec("reset role");
  }
});
test("CRUD preserves nested timestamp payloads and merges atomically", async () =>
  asUser(alice, async () => {
    const payload = {
      userId: alice,
      description: "Initial",
      timestamp: { __sheiq_timestamp: "2026-11-10T12:00:00.000Z" },
      actions: [{ done: false }],
    };
    await db.query("select public.write_record('incidents','a',$1,'create')", [
      JSON.stringify(payload),
    ]);
    await db.query(
      "select public.write_record('incidents','a','{\"description\":\"Updated\"}','update')",
    );
    const value = await scalar(
      "select public.read_record('incidents','a') as value",
    );
    assert.equal(value.description, "Updated");
    assert.deepEqual(value.actions, [{ done: false }]);
    assert.equal(value.userId, alice);
    await assert.rejects(
      db.query(
        "select public.write_record('incidents','missing','{}','update')",
      ),
    );
    await assert.rejects(
      db.query("select public.write_record('incidents','a','{}','create')"),
    );
  }));
test("other organisations cannot read or overwrite another user records", async () =>
  asUser(bob, async () => {
    assert.equal(
      await scalar("select public.read_record('incidents','a') as value"),
      null,
    );
    await assert.rejects(
      db.query("select public.write_record('incidents','a','{}','replace')"),
    );
    await assert.rejects(
      db.query("select public.delete_record('incidents','a')"),
    );
    await assert.rejects(
      db.query("select public.write_record('incidents','spoof',$1,'create')", [
        JSON.stringify({ userId: alice }),
      ]),
    );
    assert.equal(
      (await db.query("select * from public.app_records")).rows.length,
      0,
    );
  }));
test("query filters compare timestamps, booleans, numbers and in lists", async () =>
  asUser(alice, async () => {
    for (let i = 0; i < 3; i++)
      await db.query("select public.write_record('incidents',$1,$2,'create')", [
        "filter" + i,
        JSON.stringify({
          status: i === 0 ? "Closed" : "Open",
          score: i,
          enabled: i > 0,
          timestamp: { __sheiq_timestamp: `2026-11-${11 + i}T12:00:00.000Z` },
        }),
      ]);
    const rows = await db.query<any>(
      "select * from public.list_records('incidents',$1,$2,0,500)",
      [
        JSON.stringify([
          { field: "status", op: "in", value: ["Open"] },
          { field: "score", op: ">=", value: 1 },
          { field: "enabled", op: "==", value: true },
          {
            field: "timestamp",
            op: ">=",
            value: { __sheiq_timestamp: "2026-11-12T00:00:00.000Z" },
          },
        ]),
        JSON.stringify([{ field: "score", direction: "desc" }]),
      ],
    );
    assert.deepEqual(
      rows.rows.map((r) => r.id),
      ["filter2", "filter1"],
    );
    assert.equal(
      (
        await db.query(
          "select * from public.list_records('incidents','[]','[]',1,1)",
        )
      ).rows.length,
      1,
    );
  }));
test("profiles cannot self-promote or change membership through JSON payload", async () =>
  asUser(alice, async () => {
    for (const payload of [
      { role: "admin" },
      { organizationId: "spoof" },
      { planId: "enterprise" },
    ])
      await assert.rejects(
        db.query("select public.write_record('userProfiles',$1,$2,'update')", [
          alice,
          JSON.stringify(payload),
        ]),
      );
    await db.query(
      "select public.write_record('userProfiles',$1,'{\"displayName\":\"Updated Alice\"}','merge')",
      [alice],
    );
    assert.equal(
      (
        await scalar("select public.read_record('userProfiles',$1) as value", [
          alice,
        ])
      ).displayName,
      "Updated Alice",
    );
  }));
test("invitation binds verified email and role, expires and is single use", async () => {
  const token = await asUser(alice, () =>
    scalar(
      "select public.create_invitation('bob@example.com','she_rep') as value",
    ),
  );
  await asUser(charlie, () =>
    assert.rejects(db.query("select public.accept_invitation($1)", [token])),
  );
  await asUser(bob, () =>
    db.query("select public.accept_invitation($1)", [token]),
  );
  await asUser(bob, () =>
    assert.rejects(db.query("select public.accept_invitation($1)", [token])),
  );
  const profile = (
    await db.query<any>("select * from public.profiles where id=$1", [bob])
  ).rows[0];
  assert.equal(profile.role, "she_rep");
  await asUser(bob, async () => {
    assert.equal(
      await scalar("select public.read_record('incidents','a') as value"),
      null,
    );
    await assert.rejects(
      db.query(
        "select public.write_record('medicalTestRecords','restricted','{}','create')",
      ),
    );
    await db.query("select public.write_record('incidents','b','{}','create')");
    await assert.rejects(
      db.query("select public.create_invitation('c@example.com','admin')"),
    );
  });
  const exp = await asUser(alice, () =>
    scalar(
      "select public.create_invitation('charlie@example.com','visitor') as value",
    ),
  );
  await db.exec(
    "update public.organization_invitations set expires_at=now()-interval '1 day' where email='charlie@example.com'",
  );
  await asUser(charlie, () =>
    assert.rejects(db.query("select public.accept_invitation($1)", [exp])),
  );
});
test("administrator can manage colleagues but cannot remove self; removed users lose access", async () => {
  await asUser(alice, async () => {
    await assert.rejects(
      db.query("select public.delete_record('userProfiles',$1)", [alice]),
    );
    await db.query(
      "select public.write_record('userProfiles',$1,'{\"role\":\"visitor\"}','update')",
      [bob],
    );
  });
  await asUser(bob, () =>
    assert.rejects(
      db.query("select public.write_record('incidents','b','{}','update')"),
    ),
  );
  await asUser(alice, () =>
    db.query("select public.delete_record('userProfiles',$1)", [bob]),
  );
  await asUser(bob, async () => {
    assert.equal(
      await scalar("select public.read_record('incidents','b') as value"),
      null,
    );
    await assert.rejects(
      db.query("select public.write_record('incidents','c','{}','create')"),
    );
  });
});
test("storage access is restricted to the owner and approved upload path", async () => {
  await asUser(alice, async () => {
    await db.query(
      "insert into storage.objects(bucket_id,name) values ($1,$2)",
      ["contractor-documents", `contractor_documents/${alice}/c/d/file.pdf`],
    );
    await assert.rejects(
      db.query("insert into storage.objects(bucket_id,name) values ($1,$2)", [
        "contractor-documents",
        `contractor_documents/${charlie}/c/d/file.pdf`,
      ]),
    );
  });
  await asUser(charlie, async () => {
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
  });
});
test("investigations isolate tenants and enforce assignment, evidence and approval workflows", async () => {
  const lead = "44444444-4444-4444-8444-444444444444";
  const reviewer = "55555555-5555-4555-8555-555555555555";
  const observer = "66666666-6666-4666-8666-666666666666";
  const actionOwner = "77777777-7777-4777-8777-777777777777";
  const outsider = "88888888-8888-4888-8888-888888888888";
  await db.query("insert into auth.users(id,email) values($1,'lead@example.com'),($2,'reviewer@example.com'),($3,'visitor@example.com'),($4,'owner@example.com'),($5,'outsider@example.com')", [lead, reviewer, observer, actionOwner, outsider]);
  await db.query(`update public.profiles set organization_id=(select organization_id from public.profiles where id=$1),
    role=case when id=$3 then 'authorizer' when id=$4 then 'visitor' else 'she_rep' end
    where id in ($2,$3,$4,$5)`, [alice, lead, reviewer, observer, actionOwner]);
  const source = "investigation-test-incident";
  const read = (id: string) => scalar("select id as value from public.incident_investigations where id=$1", [id]);
  const start = () => scalar("select public.start_incident_investigation($1, 'Investigate near miss') as value", [source]);
  await asUser(alice, () => db.query("select public.write_record('incidents',$1,$2,'create')", [
    source, JSON.stringify({ type: "Near Miss", location: "Warehouse", timestamp: { __sheiq_timestamp: "2026-11-19T12:00:00Z" }, privateNotes: "Do not disclose" }),
  ]));
  await asUser(outsider, () => assert.rejects(start(), /Incident unavailable/));
  await asUser(lead, () => assert.rejects(start(), /Incident unavailable/));
  await asUser(observer, () => assert.rejects(start(), /cannot start/));
  const id = await asUser(alice, start);
  assert.ok(id);
  assert.equal(await asUser(alice, start), id);
  const change = (version: number, command: string, payload: object = {}) =>
    db.query("select public.change_incident_investigation($1,$2,$3,$4)", [id, version, command, JSON.stringify(payload)]);
  const file = `${id}/${lead}/sample`;
  const unregistered = `${id}/${lead}/unregistered`;
  const upload = (path: string) => db.query("insert into storage.objects(bucket_id,name) values('investigation-evidence',$1)", [path]);
  const findFile = (name: string) => scalar("select name as value from storage.objects where name=$1", [name]);
  await asUser(alice, async () => {
    const snapshot = await scalar("select incident as value from public.incident_investigations where id=$1", [id]);
    assert.equal(snapshot.timestamp, "2026-11-19T12:00:00Z");
    assert.equal(snapshot.privateNotes, undefined);
    await assert.rejects(change(1, "overview", { title: "Cross tenant", lead_id: outsider }), /active investigator/);
    await assert.rejects(change(1, "overview", { title: "Self review", lead_id: lead, reviewer_id: alice }), /independent reviewer/);
    await change(1, "overview", { title: "Near miss", details: "Inspection process failed", lead_id: lead, reviewer_id: reviewer });
    await assert.rejects(change(1, "submit"), /changed/);
    await assert.rejects(change(2, "submit"), /root cause/);
    await assert.rejects(db.query("update public.incident_investigations set status='approved'"), /permission denied/);
    await assert.rejects(db.query("delete from public.investigation_audit"), /permission denied/);
  });
  for (const user of [outsider, observer, actionOwner]) await asUser(user, async () => {
    assert.equal(await read(id), undefined);
    assert.equal(await scalar("select count(*)::int as value from public.investigation_audit where investigation_id=$1", [id]), 0);
    await assert.rejects(change(2, "add", { kind: "why" }), /unavailable/);
    await assert.rejects(upload(file));
  });
  await asUser(lead, async () => {
    assert.equal(await read(id), id);
    assert.equal(await scalar("select public.read_record('incidents',$1) as value", [source]), null);
    await assert.rejects(change(2, "overview", { title: "Reassignment", lead_id: alice }), /Only managers/);
    await change(2, "add", { kind: "why", title: "Why was the guard missing?", details: "Missed inspection", position: 1 });
    await assert.rejects(change(3, "add", { kind: "why", title: "Duplicate", details: "Duplicate", position: 1 }), /unique/);
    await assert.rejects(change(3, "add", { kind: "evidence", title: "Photo", object_path: file }), /upload unavailable/);
    await upload(file);
    await upload(unregistered);
    await change(3, "add", { kind: "evidence", title: "Photo", object_path: file });
    const deletion = await db.query("delete from storage.objects where name=$1 returning name", [file]);
    assert.equal(deletion.rows.length, 0);
    assert.equal(await findFile(unregistered), unregistered);
    await change(4, "add", { kind: "preventive", title: "Update checklist", assignee_id: actionOwner, due_date: "2026-12-01" });
    await change(5, "submit");
    await assert.rejects(change(6, "add", { kind: "witness" }), /unavailable/);
    await assert.rejects(change(6, "approve", { note: "Self approval" }), /unavailable/);
    await assert.rejects(upload(`${id}/${lead}/late`));
  });
  await asUser(outsider, async () => assert.equal(await findFile(file), undefined));
  await asUser(reviewer, async () => {
    assert.equal(await findFile(file), file);
    assert.equal(await findFile(unregistered), undefined);
    await assert.rejects(change(6, "approve"), /decision notes/);
    await change(6, "return", { note: "Check process findings" });
  });
  await asUser(lead, () => change(7, "submit"));
  await asUser(reviewer, () => change(8, "approve", { note: "Findings reviewed" }));
  await asUser(lead, () => assert.rejects(change(9, "close"), /Complete all/));
  await asUser(actionOwner, async () => {
    assert.equal(await read(id), id);
    const entry = await scalar("select id as value from public.investigation_entries where investigation_id=$1 and kind='preventive'", [id]);
    await assert.rejects(change(9, "complete", { entry_id: entry }), /verification notes/);
    await change(9, "complete", { entry_id: entry, note: "Updated checklist verified on site" });
  });
  await asUser(lead, async () => {
    await change(10, "close");
    assert.equal(await scalar("select status as value from public.incident_investigations where id=$1", [id]), "closed");
    assert.equal(await scalar("select actor_id as value from public.investigation_audit where investigation_id=$1 and event='Approved'", [id]), reviewer);
    await assert.rejects(change(11, "overview"), /unavailable/);
  });
});
