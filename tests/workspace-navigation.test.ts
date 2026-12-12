import assert from "node:assert/strict";
import test from "node:test";
import { frequentTasks, moduleFor, navigationTasks, navigationTrail, recentDestinations, registerDestinations } from "../src/lib/workspace-navigation";
import { workspacePages } from "../src/lib/workspace-preferences";
import type { UserRole } from "../src/lib/types";
import { existsSync } from "node:fs";

const pages = workspacePages.map(([href, label]) => ({ href, label }));

test("dashboard tasks link straight to existing pages and match role access", () => {
  for (const role of ["admin", "she_officer", "she_rep", "authorizer", "visitor"] as UserRole[]) {
    const links = frequentTasks(pages, role);
    assert.ok(links.length >= 3);
    assert.ok(links.every(task => existsSync("src/app/(app)" + task.href + "/page.tsx")));
    assert.equal(links.some(task => task.href.endsWith("/incidents/new")), ["admin", "she_rep", "she_officer"].includes(role));
  }
  assert.deepEqual(navigationTasks([], "admin"), []);
  assert.ok(!navigationTasks(pages, "visitor").some(task => task.href.endsWith("/new")));
  assert.ok(!registerDestinations(pages).some(item => item.label === "Medical record"));
});

test("breadcrumbs resolve record owners, real registers and the current task", () => {
  assert.equal(moduleFor("/records/ppeItems/example", pages)?.href, "/ppe-management");
  assert.deepEqual(navigationTrail("/records/incidents/example", pages, "admin").slice(-2).map(link => link.label), ["Incident reports", "Incident report"]);
  assert.deepEqual(navigationTrail("/records/ppeItems/example", pages).map(link => link.href),
    ["/dashboard", "/ppe-management", "/ppe-management/items", "/records/ppeItems/example"]);
  assert.deepEqual(navigationTrail("/risk-management/incidents/new", pages, "she_officer").map(link => link.href),
    ["/dashboard", "/risk-management", "/risk-management/incidents", "/risk-management/incidents/new"]);
});

test("recent navigation keeps only recognised destinations in most-recent order", () => {
  const allowed = [...pages, ...registerDestinations(pages)];
  assert.deepEqual(recentDestinations(["/library", "/ppe-management/items", "/user-management", "/records/incidents/private", "/dashboard"], "/ppe-management/items", allowed),
    ["/ppe-management/items", "/library"]);
  assert.deepEqual(recentDestinations({}, "/dashboard", pages), []);
});
