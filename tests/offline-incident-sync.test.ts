import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { emptySpillResponse, spillResponseSchema, validateSpillClosure } from "../src/lib/spill-response";
import { syncIncidentItems, type PendingIncident, type SyncAdapter } from "../src/lib/offline/incident-sync";

const item: PendingIncident = {
  id: "record-1", userId: "alice", organizationId: "org-1",
  queuedAt: "2026-11-18T10:00:00.000Z",
  payload: {
    userId: "alice", organizationId: "org-1", type: "Near Miss",
    description: "Synthetic near miss for sync testing", location: "Test area",
    timestamp: "2026-11-18T10:00:00.000Z", region: "QA", reportedBy: "Tester",
  },
};
function adapter(overrides: Partial<SyncAdapter> = {}) {
  const events: string[] = [];
  const value: SyncAdapter = {
    isOnline: () => true,
    currentUserId: async () => "alice",
    create: async report => { events.push(`create:${report.id}`); },
    read: async () => null,
    remove: async id => { events.push(`remove:${id}`); },
    markError: async (_, message) => { events.push(`error:${message}`); },
    ...overrides,
  };
  return { value, events };
}
test("offline reports stay queued without a network request", async () => {
  const { value, events } = adapter({ isOnline: () => false });
  await syncIncidentItems([item], "alice", "org-1", value);
  assert.deepEqual(events, []);
});
test("matching owner creates once and clears the queue", async () => {
  const { value, events } = adapter();
  await syncIncidentItems([item], "alice", "org-1", value);
  assert.deepEqual(events, ["create:record-1", "remove:record-1"]);
});
test("a lost create response resolves only a matching owned server record", async () => {
  const { value, events } = adapter({
    create: async () => { throw new Error("Record state conflict"); },
    read: async () => ({ ...item.payload, id: item.id }),
  });
  await syncIncidentItems([item], "alice", "org-1", value);
  assert.deepEqual(events, ["remove:record-1"]);
});
test("a different existing record remains pending and is never replaced", async () => {
  const { value, events } = adapter({
    create: async () => { throw new Error("Record state conflict"); },
    read: async () => ({ ...item.payload, description: "Different event" }),
  });
  await syncIncidentItems([item], "alice", "org-1", value);
  assert.deepEqual(events, ["error:Record state conflict"]);
});
test("a conflict cannot clear a report owned by another tenant or recorded at another location", async () => {
  for (const mismatch of [{ userId: "bob" }, { organizationId: "org-2" }, { location: "Another site" }]) {
    const { value, events } = adapter({
      create: async () => { throw new Error("Record state conflict"); },
      read: async () => ({ ...item.payload, ...mismatch }),
    });
    await syncIncidentItems([item], "alice", "org-1", value);
    assert.deepEqual(events, ["error:Record state conflict"]);
  }
});
test("account or organisation changes cannot deliver another user's outbox", async () => {
  const { value, events } = adapter();
  await syncIncidentItems([item], "bob", "org-1", value);
  await syncIncidentItems([item], "alice", "org-2", value);
  await syncIncidentItems([item], "alice", "org-1", { ...value, currentUserId: async () => "bob" });
  assert.deepEqual(events, []);
});
test("server rejection retains the report for retry", async () => {
  const { value, events } = adapter({
    create: async () => { throw new Error("Permission denied"); },
  });
  await syncIncidentItems([item], "alice", "org-1", value);
  assert.deepEqual(events, ["error:Permission denied"]);
});

test("spill reports can be logged early and need completed recovery before closure", () => {
  const fields = z.object({
    isEnvironmentalSpill: z.boolean(), status: z.string(), spillResponse: spillResponseSchema,
  }).superRefine(validateSpillClosure);
  const open = { isEnvironmentalSpill: true, status: "Open", spillResponse: emptySpillResponse };
  assert.equal(fields.safeParse(open).success, true);
  assert.equal(fields.safeParse({ ...open, isEnvironmentalSpill: false, status: "Closed" }).success, true);
  const closed = fields.safeParse({ ...open, status: "Closed" });
  assert.equal(closed.success, false);
  if (!closed.success) assert.deepEqual(closed.error.issues.map(issue => issue.path), [
    ["spillResponse", "stage"], ["spillResponse", "recovery"],
  ]);
  const completed = { ...open, status: "Closed", spillResponse: { ...emptySpillResponse, stage: "complete", recovery: "  Cleanup checked. " } };
  assert.equal(fields.parse(completed).spillResponse.recovery, "Cleanup checked.");
});

test("a retried spill report preserves its response details when resolving a duplicate", async () => {
  const spill = { ...emptySpillResponse, material: "Hydraulic oil" };
  const queued = { ...item, payload: { ...item.payload, spillResponse: spill } };
  const conflict = async () => { throw new Error("Record state conflict"); };
  const same = adapter({
    create: conflict,
    read: async () => ({ ...item.payload, spillResponse: { ...spill, material: "Hydraulic oil" } }),
  });
  const incomplete = adapter({ create: conflict, read: async () => item.payload });
  await syncIncidentItems([queued], "alice", "org-1", same.value);
  await syncIncidentItems([queued], "alice", "org-1", incomplete.value);
  assert.deepEqual(same.events, ["remove:record-1"]);
  assert.deepEqual(incomplete.events, ["error:Record state conflict"]);
});
