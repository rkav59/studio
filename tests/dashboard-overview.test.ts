import assert from "node:assert/strict";
import test from "node:test";
import { dashboardActionOrder, dashboardIncidentHref, dashboardReportingPeriod, dashboardSectionOrder } from "../src/lib/dashboard-overview";
import { incidentMatchesFilters } from "../src/lib/audit-workflows";
import { preferenceSchema } from "../src/lib/workspace-preferences";
import type { HubActionItem } from "../src/lib/hub-actions";
import type { Incident } from "../src/lib/types";

test("dashboard settings preserve older visibility selections and resolve new sections by role", () => {
  const old = preferenceSchema.parse({ dashboardSections: ["events"], dashboardMetrics: ["audits", "incidents"] });
  assert.deepEqual(old.dashboardSections, ["events"]);
  assert.deepEqual(old.dashboardMetrics, ["audits", "incidents"]);
  assert.equal(dashboardSectionOrder("admin", old.dashboardSectionOrder)[0], "performance");
  assert.equal(dashboardSectionOrder("authorizer", old.dashboardSectionOrder)[0], "events");
  const updated = preferenceSchema.parse({ ...old, dashboardSectionOrder: ["recent", "events"], hideDashboardActivity: true });
  assert.deepEqual(dashboardSectionOrder("authorizer", updated.dashboardSectionOrder), ["recent", "events", "auditProgress", "trends", "performance"]);
  assert.equal(updated.hideDashboardActivity, true);
});

test("dashboard compares through the equivalent point in the preceding period", () => {
  const current = new Date(2026, 11, 24, 12, 30);
  assert.deepEqual(dashboardReportingPeriod(current.getTime(), 6), {
    currentStart: new Date(2026, 6, 1).getTime(),
    previousStart: new Date(2026, 0, 1).getTime(),
    previousEnd: new Date(2026, 5, 24, 12, 30).getTime(),
  });
});

test("dashboard prioritizes critical work, then earlier due dates within an urgency level", () => {
  const item = (id: string, urgency: HubActionItem["urgency"], dueDate?: string): HubActionItem => ({
    id, urgency, dueDate, title: id, kind: "action", context: "", source: "Meeting action", href: "/records/sheMeetings/" + id,
  });
  const items = [item("high", "high", "2026-12-01"), item("no due", "critical"), item("later", "critical", "2026-12-20"), item("earlier", "critical", "2026-12-02")];
  assert.deepEqual(dashboardActionOrder(items).map(entry => entry.id), ["earlier", "later", "no due", "high"]);
  assert.equal(items[0].id, "high");
});

test("dashboard report links preserve owner, exact period and metric filters", () => {
  const from = Date.parse("2026-12-01T00:00:00Z");
  const to = Date.parse("2026-12-24T12:30:00Z");
  const url = new URL(dashboardIncidentHref("owner+id", "lostDays", { from, to }), "https://example.test");
  assert.equal(url.pathname, "/risk-management/incidents");
  const filters = {
    owner: url.searchParams.get("owner") ?? undefined,
    from: Number(url.searchParams.get("from")), to: Number(url.searchParams.get("to")),
    type: url.searchParams.get("type") ?? undefined, lostDays: url.searchParams.get("lostDays") === "true",
    unresolved: false, awaitingReview: false, recordable: false,
  };
  const matching = { userId: "owner+id", timestamp: new Date(to).toISOString(), type: "Incident", lostWorkDays: 1 } as Incident;
  assert.equal(incidentMatchesFilters(matching, filters), true);
  for (const change of [{ userId: "another" }, { timestamp: new Date(to + 1).toISOString() }, { type: "Near Miss" as const }, { lostWorkDays: 0 }]) {
    assert.equal(incidentMatchesFilters({ ...matching, ...change }, filters), false);
  }
});
