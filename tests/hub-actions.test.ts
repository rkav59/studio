import { test } from "node:test";
import assert from "node:assert/strict";
import { actionDueLabel, actionUrgency, buildHubActionItems, isAssignedToUser, type HubActionData } from "../src/lib/hub-actions";
import type { UserProfile } from "../src/lib/types";

const profile: UserProfile = {
  id: "user-1", email: "alex@example.com", displayName: "Alex Nkosi", country: "ZA",
  createdAt: "2026-01-01", organizationId: "org-1", role: "authorizer", planId: "pro",
};

test("hub action urgency prioritises overdue work and preserves stronger severity", () => {
  const now = new Date(2026, 10, 21, 12);
  assert.equal(actionUrgency("2026-11-20", "low", now), "critical");
  assert.equal(actionUrgency("2026-11-21", "low", now), "high");
  assert.equal(actionUrgency("2026-11-26", "low", now), "medium");
  assert.equal(actionUrgency("2026-12-20", "low", now), "low");
  assert.equal(actionUrgency("2026-12-20", "critical", now), "critical");
  assert.equal(actionDueLabel("2026-11-20", now), "Overdue by 1 day");
  assert.equal(actionDueLabel(undefined, now), "No due date");
});

test("assignee matching is exact and case insensitive", () => {
  assert.equal(isAssignedToUser(" alex nkosi ", profile), true);
  assert.equal(isAssignedToUser("ALEX@EXAMPLE.COM", profile), true);
  assert.equal(isAssignedToUser("Alex", profile), false);
});

test("hub action items include the user's open work and assigned approvals in urgency order", () => {
  const data: HubActionData = {
    meetings: [{ id: "m1", title: "Safety meeting", actionItems: [
      { id: "a1", description: "Close the guard finding", assignedTo: "Alex Nkosi", dueDate: "2020-01-01", status: "Open" },
      { id: "a2", description: "Someone else's task", assignedTo: "Pat", status: "Open" },
      { id: "a3", description: "Finished task", assignedTo: "Alex Nkosi", status: "Completed" },
    ] }] as any,
    drills: [], assessments: [], riskRegister: [], audits: [], contractors: [],
    permits: [{ id: "p1", ptwNumber: "PTW-7", workDescription: "Roof work", location: "Plant", status: "Requested", startDate: "2030-01-01" }] as any,
    investigationActions: [{ id: "ia1", title: "Update procedure", due_date: null, investigation_id: "i1", investigation_title: "Forklift event", investigation_number: 3 }],
    investigationReviews: [{ id: "i2", number: 4, title: "Spill review", due_date: null, reviewer_id: "user-1" }],
  };
  const items = buildHubActionItems(data, profile);
  assert.deepEqual(items.map(item => item.id), ["meeting-m1-a1", "permit-p1", "investigation-review-i2", "investigation-action-ia1"]);
  assert.deepEqual(items.map(item => item.kind), ["action", "approval", "approval", "action"]);
  assert.equal(items.some(item => item.title === "Someone else's task"), false);
  assert.equal(items.some(item => item.title === "Finished task"), false);
});
