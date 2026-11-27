import assert from "node:assert/strict";
import test from "node:test";
import { needsWorkspaceSetup, WORKSPACE_ENTRY_PATH, workspaceHomeDestination } from "../src/lib/workspace-setup";
import { guideForPath } from "../src/lib/guide-content";
import { canAccessUserManagement, organisationFeaturesVisible } from "../src/lib/plan-visibility";

test("invitation and welcome entry flows share the workspace setup route", () => {
  assert.equal(WORKSPACE_ENTRY_PATH, "/workspace");
});

test("guide preference writes do not count as completing workspace setup", () => {
  assert.equal(needsWorkspaceSetup(true, false), true);
  assert.equal(needsWorkspaceSetup(true, true), false);
  assert.equal(needsWorkspaceSetup(false, false), true);
});

test("individual plans hide organisation features even for administrators", () => {
  const visible = organisationFeaturesVisible({
    billingEnabled: true,
    isPending: false,
    isError: false,
    plan: "individual_professional",
  });
  assert.equal(visible, false);
  assert.equal(canAccessUserManagement("admin", visible), false);
});

test("organisation plans retain administrator access to user management", () => {
  const visible = organisationFeaturesVisible({
    billingEnabled: true,
    isPending: false,
    isError: false,
    plan: "organisation_pro",
  });
  assert.equal(visible, true);
  assert.equal(canAccessUserManagement("admin", visible), true);
});

test("the workspace entry route keeps incomplete and unverified setups in settings", () => {
  assert.equal(workspaceHomeDestination({ isLoading: true, hasError: false, needsSetup: true, landingPage: "/dashboard" }), null);
  assert.equal(workspaceHomeDestination({ isLoading: false, hasError: true, needsSetup: false, landingPage: "/dashboard" }), "/settings#workspace");
  assert.equal(workspaceHomeDestination({ isLoading: false, hasError: false, needsSetup: true, landingPage: "/dashboard" }), "/settings#workspace");
  assert.equal(workspaceHomeDestination({ isLoading: false, hasError: false, needsSetup: false, landingPage: "/dashboard" }), "/dashboard");
});

test("individual plan admin guidance omits User Management while organisation plans keep it", () => {
  const individualGuide = guideForPath("/dashboard", "admin", false);
  assert.equal(individualGuide.steps.some(step => step.action?.href === "/user-management"), false);
  const organisationGuide = guideForPath("/dashboard", "admin", true);
  assert.equal(organisationGuide.steps.some(step => step.action?.href === "/user-management"), true);
});
