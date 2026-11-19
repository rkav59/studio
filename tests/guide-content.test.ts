import test from "node:test";
import assert from "node:assert/strict";
import { guideForPath } from "../src/lib/guide-content";
import type { UserRole } from "../src/lib/types";

const roles: UserRole[] = ["admin", "she_officer", "she_rep", "authorizer", "visitor"];
const createRoutes = [
  "/risk-management/incidents/new", "/risk-management/hazards/new",
  "/risk-management/assessments/new", "/risk-management/risk-register/new",
  "/ppe-management/inspections/new",
];

test("dashboard guidance differs for every assigned role", () => {
  const titles = roles.map(role => guideForPath("/dashboard", role).title);
  assert.equal(new Set(titles).size, roles.length);
  assert.match(guideForPath("/dashboard", "admin").steps[0].action?.href ?? "", /user-management/);
  assert.match(guideForPath("/dashboard", "she_rep").steps[0].action?.href ?? "", /incidents\/new/);
});

test("read-only roles never receive create links on guided pages", () => {
  for (const role of ["authorizer", "visitor"] as const) {
    for (const path of ["/dashboard", "/risk-management", "/sheq-audit", "/ppe-management", ...createRoutes]) {
      const guide = guideForPath(path, role);
      assert.ok(guide.steps.every(step => !step.action || !createRoutes.includes(step.action.href)), `${role}: ${path}`);
    }
  }
});

test("representatives can report but are not directed to manage the risk register", () => {
  const report = guideForPath("/risk-management/incidents/new", "she_rep");
  assert.equal(report.title, "Report an event");
  const risk = guideForPath("/risk-management", "she_rep");
  assert.ok(risk.steps.every(step => step.action?.href !== "/risk-management/risk-register/new"));
  assert.match(guideForPath("/risk-management/risk-register/new", "she_rep").intro, /does not include creating/);
  assert.equal(guideForPath("/risk-management/risk-register/new", "she_officer").title, "Add a risk register entry");
});

test("every role and key route has actionable detail and a verification check", () => {
  for (const role of roles) {
    for (const path of ["/dashboard", "/risk-management", "/sheq-audit", "/ppe-management", "/she-meetings", "/training-competence", "/emergency-preparedness", "/contractor-safety", "/health-monitoring", ...createRoutes]) {
      const guide = guideForPath(path, role);
      assert.ok(guide.intro.length > 20);
      assert.ok(guide.steps.length >= 2);
      for (const step of guide.steps) {
        assert.ok(step.detail.length > 30, `${role}: ${path}: ${step.title}`);
        assert.ok(step.check.length > 20, `${role}: ${path}: ${step.title}`);
        if (step.action) assert.ok(step.action.href.startsWith("/"));
      }
    }
  }
});

test("representatives receive meeting and training guidance without management claims", () => {
  assert.match(guideForPath("/she-meetings", "she_rep").steps[2].title, /Pass on follow-up/);
  assert.match(guideForPath("/training-competence", "she_rep").steps[1].title, /Record evidence/);
  assert.match(guideForPath("/contractor-safety", "she_rep").intro, /does not include creating/);
});
