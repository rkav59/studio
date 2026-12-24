import assert from "node:assert/strict";
import test from "node:test";
import { encodeOperationalDraft, operationalDraftKey, readOperationalDraft } from "../src/lib/operational-form-draft";

test("draft identity isolates users, workspaces, roles and operational forms", () => {
  const key = operationalDraftKey("workspace:1", "user", "she_officer:incident");
  assert.notEqual(key, operationalDraftKey("workspace", "1:user", "she_officer:incident"));
  assert.notEqual(key, operationalDraftKey("workspace:1", "another", "she_officer:incident"));
  assert.notEqual(key, operationalDraftKey("workspace:1", "user", "visitor:incident"));
  assert.notEqual(key, operationalDraftKey("workspace:1", "user", "she_officer:pre-task"));
});

test("incomplete nested drafts preserve user input and hydrate real Date values", () => {
  const date = new Date("2026-12-24T12:00:00Z");
  const values = { description: "", timestamp: date, checks: [{ selected: false, due: date }], result: null };
  assert.deepEqual(readOperationalDraft(encodeOperationalDraft(values, 1000), 2000), values);
});

test("expired, future, corrupt and oversized drafts are rejected", () => {
  const raw = encodeOperationalDraft({ summary: "Example" }, 1000);
  assert.equal(readOperationalDraft(raw, 1000 + 24 * 60 * 60 * 1000), null);
  assert.equal(readOperationalDraft(raw, 999), null);
  assert.equal(readOperationalDraft("{", 1000), null);
  assert.equal(readOperationalDraft('{"savedAt":1000,"values":[]}', 1000), null);
  assert.equal(readOperationalDraft('{"savedAt":1000,"values":{"date":{"__sheiq_timestamp":"invalid"}}}', 1000), null);
  assert.throws(() => encodeOperationalDraft({ summary: "x".repeat(300_000) }), /storage limit/);
});
