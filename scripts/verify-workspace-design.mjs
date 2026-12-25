import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

const base = "http://127.0.0.1:3100";
const database = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(database, "http://127.0.0.1:54321", "This check creates records only in the local CI database");
const client = createClient(database, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const email = `workspace-${randomUUID()}@example.com`;
const password = randomUUID() + "Aa!";
const { data, error } = await client.auth.signUp({ email, password, options: { data: { displayName: "Workspace tester" } } });
assert.ifError(error);
assert.ok(data.session, "Local email confirmation must allow the test user to sign in");
const itemName = "Acceptance test safety glasses";
const itemId = randomUUID();
const seed = await client.rpc("write_record", {
  collection_name: "ppeItems", record_id: itemId, write_mode: "create",
  payload: { userId: data.user.id, name: itemName, type: "Safety glasses", category: "Eye protection", status: "Active", currentStock: 12, reorderLevel: 3, unit: "pairs" },
});
assert.ifError(seed.error);
const plan = await client.rpc("write_record", {
  collection_name: "emergencyPlans", record_id: randomUUID(), write_mode: "create",
  payload: { userId: data.user.id, planName: "Acceptance test plan" },
});
assert.ifError(plan.error);
const dashboardTask = "Verify warehouse barriers";
const dashboardMeetingId = randomUUID();
const yesterday = new Date(Date.now() - 86_400_000).toISOString();
const meeting = await client.rpc("write_record", {
  collection_name: "sheMeetings", record_id: dashboardMeetingId, write_mode: "create",
  payload: { userId: data.user.id, title: "Dashboard verification meeting", meetingDate: yesterday,
    actionItems: [{ id: randomUUID(), description: dashboardTask, assignedTo: data.user.id, dueDate: yesterday, status: "Open" }] },
});
assert.ifError(meeting.error);
const reportTitle = "Warehouse visitor reported a near miss";
const reportId = randomUUID();
const report = await client.rpc("write_record", {
  collection_name: "incidents", record_id: reportId, write_mode: "create",
  payload: { userId: data.user.id, type: "Near Miss", description: reportTitle, location: "Warehouse",
    region: "Central", reportedBy: "Workspace tester", timestamp: yesterday, status: "Open" },
});
assert.ifError(report.error);

const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR, "package.json"))("playwright");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", "3100"], { stdio: "inherit" });
let browser, page;
try {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    ready = await fetch(base + "/sign-in").then(r => r.ok).catch(() => false);
    if (!ready) await wait(500);
  }
  assert.ok(ready, "Application server must start");
  browser = await chromium.launch();
  page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  const overflow = new Map();
  const visited = new Set();
  async function checkPageWidth(route, width, theme) {
    visited.add(route.split("/")[0]);
    const details = await page.evaluate(() => {
      if (document.documentElement.scrollWidth <= innerWidth) return null;
      return Array.from(document.querySelectorAll("main *")).filter(el => {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.right <= innerWidth + 1) return false;
        for (let parent = el.parentElement; parent && parent.tagName !== "BODY"; parent = parent.parentElement) {
          if (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(parent).overflowX)) return false;
        }
        return true;
      }).slice(0, 10).map(el => ({
        tag: el.tagName, class: el.getAttribute("class")?.slice(0, 160),
        width: Math.round(el.getBoundingClientRect().width), text: el.textContent?.trim().slice(0, 55),
      }));
    });
    if (details && !overflow.has(route)) {
      overflow.set(route, { width, theme, elements: details });
      console.error("Horizontal overflow", route, width, theme, details);
    }
  }
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base + "/ppe-management/items");
  await page.waitForURL("**/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(url => url.pathname === "/settings");
  console.log("Signed in and reached first-time workspace setup.");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/dashboard");
    const priority = page.getByRole("region", { name: "Requires attention" });
    const assigned = priority.getByRole("link", { name: dashboardTask, exact: true });
    await assigned.waitFor({ timeout: 5000 });
    assert.match(await assigned.getAttribute("href"), new RegExp("/records/sheMeetings/" + dashboardMeetingId + "#record-actionItems-item-"));
    const kpis = page.getByRole("region", { name: "Key safety indicators" });
    await kpis.getByRole("link", { name: "Near misses", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/risk-management/incidents" && url.searchParams.get("type") === "Near Miss");
    await page.getByRole("main").getByRole("link", { name: new RegExp(reportTitle) }).waitFor({ timeout: 15000 });
    await page.goto(base + "/dashboard");
    const frequent = page.getByRole("navigation", { name: "Frequent tasks" });
    await frequent.getByRole("link", { name: "Report an incident" }).click();
    await page.waitForURL("**/risk-management/incidents/new");
    const description = page.getByRole("textbox", { name: "Description of Event" });
    const draftText = "Verify recovery of an unfinished warehouse report.";
    await description.fill(draftText);
    await page.getByRole("status").filter({ hasText: "Draft saved on this device" }).waitFor({ timeout: 10000 });
    await page.reload();
    await page.getByRole("button", { name: "Restore draft", exact: true }).click({ timeout: 10000 });
    assert.equal(await description.inputValue(), draftText);
    assert.equal(await page.getByRole("textbox", { name: "Reported By" }).inputValue(), "Workspace tester");
    await page.reload();
    await page.getByRole("button", { name: "Discard draft", exact: true }).click({ timeout: 10000 });
    await page.reload();
    await description.waitFor();
    assert.equal(await description.inputValue(), "");
    assert.equal(await page.getByRole("button", { name: "Restore draft", exact: true }).count(), 0);
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await crumbs.getByRole("link", { name: "Dashboard" }).click();
    if (width < 600) await page.getByRole("button", { name: "Search workspace", exact: true }).click();
    const search = page.getByRole("combobox", { name: "Search pages, functions and records" });
    await search.fill("PPE inventory");
    await page.getByRole("option", { name: /PPE inventory/i }).first().click();
    await page.waitForURL("**/ppe-management/items");
    const inventory = page.getByRole("searchbox", { name: "Search PPE inventory" });
    await inventory.fill("Acceptance test");
    await crumbs.getByRole("link", { name: "PPE Management", exact: true }).click();
    await page.getByRole("navigation", { name: "PPE Management sections" }).getByRole("link", { name: /inventory|items/i }).first().click();
    await inventory.waitFor();
    const inventoryTable = page.getByRole("table", { name: "PPE inventory", exact: true });
    const record = inventoryTable.getByRole("button", { name: itemName, exact: true });
    await record.waitFor();
    const layout = await inventoryTable.evaluate(table => {
      const wrapper = table.parentElement;
      return { display: getComputedStyle(table).display, overflows: wrapper.scrollWidth > wrapper.clientWidth };
    });
    await checkPageWidth("ppe-management/items", width, "default");
    assert.equal(layout.display, width < 768 ? "block" : "table");
    if (width < 768) {
      assert.equal(layout.overflows, false);
      assert.ok((await record.boundingBox()).height >= 44, "Register record name meets the touch height");
    }
    assert.equal(await inventory.inputValue(), "Acceptance test", "Register search survives a module round trip");
    if (width < 600) {
      await page.setViewportSize({ width, height: 420 });
      const edit = page.getByRole("button", { name: "Edit " + itemName, exact: true });
      await edit.scrollIntoViewIfNeeded();
      await edit.evaluate(button => button.addEventListener("click", () => sessionStorage.setItem("test-departure-y", String(window.scrollY)), { capture: true, once: true }));
      await edit.click();
      await page.waitForURL("**/ppe-management/items/edit/" + itemId);
      const position = await page.evaluate(() => Number(sessionStorage.getItem("test-departure-y")));
      assert.ok(position > 0, "The mobile register must be scrolled before entering the edit form");
      await page.goBack();
      await edit.waitFor();
      await page.waitForFunction(y => Math.abs(window.scrollY - y) < 3, position);
    } else {
      await page.getByRole("button", { name: "Pin page", exact: true }).click();
      await page.getByRole("button", { name: "Unpin page", exact: true }).click();
      await page.getByRole("button", { name: "Pin page", exact: true }).waitFor();
      await page.getByRole("button", { name: "Recent pages navigation" }).click();
      await page.getByRole("list").filter({ has: page.getByRole("link", { name: "PPE inventory", exact: true }) }).first().waitFor();
    }
    if (width < 600) await page.getByRole("button", { name: "Search workspace", exact: true }).click();
    await search.fill(itemName);
    await page.getByRole("option", { name: new RegExp(itemName, "i") }).first().click();
    await page.waitForURL("**/records/ppeItems/" + itemId);
  }
  console.log("Signed-in checks passed for tasks, breadcrumbs, page and record search, pins, recent pages and register return.");
  const modules = ["emergency-preparedness", "risk-management", "health-monitoring", "ppe-management", "she-meetings", "sheq-audit", "training-competence", "contractor-safety", "permit-to-work", "job-cards"];
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    const height = width === 320 ? 420 : 900;
    await page.setViewportSize({ width, height });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => localStorage.setItem("theme", value), theme);
      await page.goto(base + "/dashboard");
      await page.getByRole("region", { name: "Requires attention" }).getByRole("link", { name: dashboardTask }).waitFor();
      await page.getByRole("region", { name: "Key safety indicators" }).waitFor();
      await checkPageWidth("dashboard", width, theme);
      await page.goto(base + "/risk-management/incidents/new");
      await page.getByRole("textbox", { name: "Description of Event" }).waitFor();
      await checkPageWidth("risk-management/incidents/new", width, theme);
      for (const module of modules) {
        await page.goto(base + "/" + module);
        const nav = page.getByRole("navigation", { name: / sections$/ });
        await nav.waitFor();
        assert.equal(await page.locator("html").evaluate(el => el.classList.contains("dark")), theme === "dark");
        await checkPageWidth(module, width, theme);
      }
      if ([320, 768, 1440].includes(width)) {
        for (const [route, title] of Object.entries({
          "contact-support": "Contact Support", faq: "Frequently Asked Questions",
          payments: "Billing & Payments", "data-visualization": "Data Visualization",
          "dashboard/kpi-settings": "KPI settings", "risk-management/investigations": "Incident investigations",
          dashboard: "Dashboard", "emergency-preparedness": "Emergency Preparedness",
          "checklist-templates": "Checklist Template Library", library: "Library", maintenance: "Asset maintenance",
          "laboratory-safety": "Laboratory Safety", "crane-hoist-safety": "Crane and Hoist Safety",
          "environmental-monitoring": "Environmental monitoring", "she-notifications": "SHE notifications",
          "ai-recommendations": "Ask Mimo", "user-profile": "User Profile",
          settings: "Settings", "user-management": "User Management", billing: "Plans for safer, smarter work",
        })) {
          await page.goto(base + "/" + route);
          await page.getByRole("heading", { name: title, level: 1, exact: true }).waitFor();
          await checkPageWidth(route, width, theme);
        }
        await page.goto(base + "/mimo");
        await page.getByRole("textbox", { name: "Message Mimo" }).first().waitFor();
        await checkPageWidth("mimo", width, theme);
        await page.goto(base + "/welcome");
        await page.getByRole("heading", { level: 1, name: /You.re in,/ }).waitFor();
        await checkPageWidth("welcome", width, theme);
        for (const route of ["she-meetings/meetings/new", "emergency-preparedness/drills/new"]) {
          await page.goto(base + "/" + route);
          await page.getByRole("button", { name: "Add Action Item" }).click();
          await page.getByPlaceholder("Specific action required").fill("Verify barriers");
          await page.getByPlaceholder("Name or Team").fill("Shift lead");
          if (width < 640) {
            const date = page.getByLabel("Due Date (Optional)", { exact: true });
            assert.equal(await date.getAttribute("type"), "date");
            await date.fill("2026-12-25");
            assert.equal(await date.inputValue(), "2026-12-25");
          } else {
            const picker = page.getByRole("button", { name: "Due Date (Optional)", exact: true });
            await picker.click();
            await page.getByRole("grid").waitFor();
            await page.keyboard.press("Escape");
          }
          await checkPageWidth(route, width, theme);
          await page.getByRole("button", { name: "Remove action item 1" }).click();
          assert.equal(await page.getByPlaceholder("Specific action required").count(), 0);
        }
      }
      await page.goto(base + "/ppe-management/items");
      await page.getByRole("searchbox", { name: "Search PPE inventory" }).fill("Acceptance test");
      const name = page.getByRole("button", { name: itemName, exact: true });
      await name.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert.ok((await dialog.innerText()).includes(itemName));
      const box = await dialog.boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, `Dialog exceeds ${width}×${height} viewport in ${theme} mode: ${JSON.stringify(box)}`);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      const remove = page.getByRole("button", { name: "Delete " + itemName, exact: true });
      await remove.click();
      const confirm = page.getByRole("alertdialog", { name: "Delete PPE Item?" });
      await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
      await confirm.waitFor({ state: "hidden" });
      assert.ok(await name.isVisible(), "Cancelling deletion must preserve the item");
      console.log(`Checked authenticated modules, register search and record dialog: ${width}px ${theme}`);
    }
  }
  await page.setViewportSize({ width: 320, height: 420 });
  await page.goto(base + "/risk-management/incidents/new");
  const incidentDate = page.getByLabel("Date & Time of Occurrence");
  await page.locator('input[type="datetime-local"]').waitFor();
  await incidentDate.fill("2026-12-25T08:30");
  await page.getByRole("combobox", { name: "Type of Event" }).click();
  await page.getByRole("option", { name: "Near Miss", exact: true }).click();
  const offlineDescription = "Offline test near miss " + randomUUID();
  await page.getByLabel("Description of Event").fill(offlineDescription);
  await page.getByLabel(/^Location\s*\*?$/).fill("Warehouse");
  await page.getByLabel("Region/Department").fill("Operations");
  await page.getByLabel("Reported By").fill("Workspace tester");
  await page.getByText("Draft saved on this device. It expires after 24 hours.", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Restore draft", exact: true }).click();
  assert.equal(await incidentDate.inputValue(), "2026-12-25T08:30");
  assert.equal(await page.getByLabel("Description of Event").inputValue(), offlineDescription);
  await checkPageWidth("risk-management/incidents/new", 320, "dark");
  await page.context().setOffline(true);
  try {
    await page.getByRole("button", { name: "Log Incident", exact: true }).click();
    await page.getByRole("heading", { name: "Saved on this device", exact: true }).waitFor();
    await checkPageWidth("risk-management/incidents/new", 320, "dark");
  } finally {
    await page.context().setOffline(false);
  }
  await page.getByRole("heading", { name: "Synced report", exact: true }).waitFor();
  await page.goto(base + "/risk-management/incidents");
  const syncedReport = page.getByRole("link", { name: new RegExp(offlineDescription.slice(0, 55)) });
  await syncedReport.waitFor();
  assert.equal(await syncedReport.count(), 1);
  await checkPageWidth("risk-management/incidents", 320, "dark");
  await page.goto(base + "/risk-management/incidents/new");
  await page.getByText("Drafts are saved on this device and expire after 24 hours. Submit the form to save the official record.", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Restore draft", exact: true }).count(), 0);
  console.log("Verified mobile draft recovery, offline receipt, reconnection and one synced register row.");

  for (const [route, action] of Object.entries({
    "risk-management/assessments/new": "Save Assessment",
    "risk-management/pre-task/new": "Save assessment online",
    "permit-to-work/new": "Create PTW",
    "job-cards/new": "Create Job Card",
    "ppe-management/issuances/new": "Log Issuance",
  })) {
    await page.goto(base + "/" + route);
    const submit = page.getByRole("button", { name: action, exact: true });
    await submit.scrollIntoViewIfNeeded();
    const target = await submit.boundingBox();
    assert.ok(target && target.height >= 44 && target.x >= 0 && target.x + target.width <= 321, route);
    await checkPageWidth(route, 320, "dark");
  }
  console.log("Checked 320 px entry forms for risk assessments, pre-task assessments, permits, job cards and PPE issuance.");

  for (const [route, destination] of [["workspace", "/settings"], ["document-ai", "/library"]]) {
    await page.goto(base + "/" + route);
    await page.waitForURL(url => url.pathname === destination);
    visited.add(route);
  }
  const directory = "src/app/(app)";
  const modulesWithHome = readdirSync(directory).filter(name => existsSync(join(directory, name, "page.tsx")));
  assert.deepEqual(modulesWithHome.filter(name => !visited.has(name)), [], "Every workspace module home must be exercised");
  console.log(`Verified all ${modulesWithHome.length} workspace module homes and entry routes.`);
  assert.deepEqual(errors, []);
  assert.equal(overflow.size, 0, JSON.stringify(Object.fromEntries(overflow)));
} catch (error) {
  if (page) {
    console.error("Workspace check failed on", new URL(page.url()).pathname, page.viewportSize());
    console.error("Visible headings:", await page.getByRole("heading").allTextContents());
    console.error("Alerts:", await page.getByRole("alert").allTextContents());
  }
  throw error;
} finally {
  await browser?.close();
  server.kill();
  await client.auth.signOut();
}
