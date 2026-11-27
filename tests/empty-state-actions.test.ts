import { test } from "node:test";
import assert from "node:assert/strict";
import { canManageTrainingCourses, canStartMonitoringAdd, kpiSourceHref } from "../src/lib/empty-state-actions";

test("monitoring add action is available only before a form opens and while no save is pending", () => {
  assert.equal(canStartMonitoringAdd(false, false), true);
  assert.equal(canStartMonitoringAdd(true, false), false);
  assert.equal(canStartMonitoringAdd(false, true), false);
  assert.equal(canStartMonitoringAdd(true, true), false);
});

test("course creation is limited to roles permitted to manage the course catalog", () => {
  assert.equal(canManageTrainingCourses("admin"), true);
  assert.equal(canManageTrainingCourses("she_officer"), true);
  assert.equal(canManageTrainingCourses("she_rep"), false);
  assert.equal(canManageTrainingCourses("authorizer"), false);
  assert.equal(canManageTrainingCourses(undefined), false);
});

test("unavailable KPI sources link to the module that records their data", () => {
  assert.equal(kpiSourceHref("audit_compliance_rate"), "/sheq-audit");
  assert.equal(kpiSourceHref("audit_action_completion_rate"), "/sheq-audit");
  assert.equal(kpiSourceHref("training_completion_rate"), "/training-competence");
  assert.equal(kpiSourceHref("meeting_action_completion_rate"), "/she-meetings");
  assert.equal(kpiSourceHref("program_count"), "/she-meetings");
  assert.equal(kpiSourceHref("incident_closure_rate"), "/risk-management");
  assert.equal(kpiSourceHref("trir"), "/dashboard/kpi-settings");
  assert.equal(kpiSourceHref("incident_rate_per_100_employees"), "/dashboard/kpi-settings");
  assert.equal(kpiSourceHref("unknown_metric"), "/dashboard/kpi-settings");
});
