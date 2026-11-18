import { test } from "node:test";
import assert from "node:assert/strict";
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
