import assert from "node:assert/strict";
import { readdirSync, existsSync, readFileSync } from "node:fs";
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
  async function openWorkflow(name) {
    const trigger = page.getByRole("navigation", { name, exact: true }).getByRole("button", { name, exact: true });
    await trigger.click();
    const menu = page.getByRole("menu", { name, exact: true });
    await menu.waitFor();
    return menu;
  }
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base + "/ppe-management/items");
  await page.waitForURL("**/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(url => url.pathname === "/settings");
  console.log("Signed in and reached first-time workspace setup.");
  for (const [width, theme] of [[320, "dark"], [768, "light"], [1440, "dark"]]) {
    await page.setViewportSize({ width, height: width === 320 ? 420 : 900 });
    await page.evaluate(value => localStorage.setItem("theme", value), theme);
    await page.goto(base + "/risk-management/incidents/new");
    const main = page.getByRole("main");
    const description = main.getByRole("textbox", { name: "Description of Event" });
    await description.waitFor();
    assert.equal(await main.count(), 1);

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    assert.ok(await skip.evaluate(element => element === document.activeElement), "Skip link is first in the tab order");
    await page.keyboard.press("Enter");
    assert.ok(await main.evaluate(element => element === document.activeElement), "Skip link moves focus to main");

    const form = main.locator("form").filter({ has: page.getByRole("textbox", { name: "Description of Event" }) });
    await form.getByRole("button", { name: "Log Incident" }).focus();
    await page.keyboard.press("Enter");
    const eventType = form.getByRole("combobox", { name: "Type of Event" });
    const error = form.getByRole("alert").filter({ hasText: "Incident type is required." });
    await error.waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox");
    assert.equal(await eventType.getAttribute("aria-invalid"), "true");
    assert.ok((await eventType.getAttribute("aria-describedby")).split(" ").includes(await error.getAttribute("id")));
    assert.ok(await eventType.evaluate(element => {
      const header = document.querySelector(".workspace-shell header");
      return element.getBoundingClientRect().bottom > header.getBoundingClientRect().bottom;
    }), "The sticky toolbar must not fully obscure the first invalid input");
    await checkPageWidth("risk-management/incidents/new", width, theme);

    if (width < 900) {
      const navigation = page.getByRole("button", { name: "Open navigation" });
      await navigation.focus();
      await page.keyboard.press("Enter");
      const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
      await drawer.getByRole("navigation", { name: "Primary navigation" }).waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Close navigation");
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
      assert.ok(await navigation.evaluate(element => element === document.activeElement), "Closing navigation restores focus");
    }
    const navigationLists = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("list");
    for (const list of await navigationLists.all()) {
      assert.ok(await list.evaluate(element => [...element.children].every(child => child.tagName === "LI")));
    }
    const noticeTrigger = page.getByRole("button", { name: /^Open notifications/ });
    assert.equal(await noticeTrigger.locator(".MuiBadge-root").getAttribute("aria-hidden"), "true");
    await page.goto(base + "/records/incidents/" + reportId);
    await page.getByText(reportTitle, { exact: true }).first().waitFor();
    assert.equal(await page.getByRole("main").count(), 1, "Record pages share the workspace main landmark");
    assert.equal(await page.locator(".workspace-view-transition").evaluate(element => getComputedStyle(element).animationName), "none");
    await checkPageWidth("records/incidents", width, theme);
  }
  console.log("Verified keyboard bypass, validation focus and error description, navigation focus return, a single main landmark and reduced motion.");

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/dashboard");
    const priority = page.getByRole("region", { name: "Requires attention" });
    const assigned = priority.getByRole("link", { name: dashboardTask, exact: true });
    await assigned.waitFor({ timeout: 5000 });
    const assignedHref = await assigned.getAttribute("href");
    assert.match(assignedHref, new RegExp("/records/sheMeetings/" + dashboardMeetingId + "#record-actionItems-item-"));
    assert.equal(await assigned.evaluate(element => getComputedStyle(element).textDecorationLine), "none");
    assert.ok(await assigned.evaluate(element => getComputedStyle(element).fontWeight >= 600));
    await assigned.click();
    await page.waitForURL(base + assignedHref);
    const actionAnchor = new URL(assignedHref, base).hash.slice(1);
    await page.locator('[id="' + actionAnchor + '"]').waitFor();
    await page.goto(base + "/dashboard");
    const kpis = page.getByRole("region", { name: "Key safety indicators" });
    await kpis.getByRole("link", { name: "Near misses", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/risk-management/incidents" && url.searchParams.get("type") === "Near Miss");
    await page.getByRole("main").getByRole("link", { name: new RegExp(reportTitle) }).waitFor({ timeout: 15000 });
    await page.goto(base + "/dashboard");
    const frequent = await openWorkflow("Frequent tasks");
    await frequent.getByRole("menuitem", { name: "Report an incident" }).click();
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
    const ppeMenu = await openWorkflow("PPE Management sections");
    await ppeMenu.getByRole("menuitem", { name: "PPE Inventory" }).click();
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

  // These views link to the same register and should retain the dashboard scope.
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/risk-management");
    const sections = page.getByRole("navigation", { name: "Risk Management sections" });
    const trigger = sections.getByRole("button", { name: "Risk Management sections" });
    const menu = page.getByRole("menu", { name: "Risk Management sections" });
    await trigger.waitFor();
    await menu.waitFor({ state: "hidden" });
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    await trigger.press("Enter");
    await menu.waitFor();
    const expected = [
      ["Incidents & hazards", ["Incident register", "Hazard register", "Incident investigations"]],
      ["Assessments & controls", ["Pre-task Risk Assessment", "Risk Assessments", "Risk Register", "Control Monitoring"]],
      ["Compliance & tools", ["Legal register", "AI Tools"]],
    ];
    for (const [title, labels] of expected) {
      const group = menu.getByRole("group", { name: title, exact: true });
      await group.waitFor();
      assert.deepEqual((await group.getByRole("menuitem").allTextContents()).map(label => label.trim()), labels);
    }
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    assert.ok(await trigger.evaluate(element => element === document.activeElement));
    await trigger.click();
    await menu.getByRole("menuitem", { name: "AI Tools", exact: true }).click();
    await page.waitForURL(url => url.hash === "#ai-tools");
    await page.getByRole("heading", { name: "Intelligent Risk Tools" }).waitFor();
    await menu.waitFor({ state: "hidden" });
    await checkPageWidth("risk-management", width, "workflow-menu");
    await trigger.click();
    await menu.getByRole("menuitem", { name: "Incident register", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/risk-management/incidents");
  }

  await page.goto(base + "/risk-management/incidents?type=Near+Miss&recordable=true");
  const incidentViews = page.getByRole("navigation", { name: "Incident report views" });
  await incidentViews.getByRole("link", { name: "Unresolved reports" }).click();
  await page.waitForURL(url => url.pathname === "/risk-management/incidents" &&
    url.searchParams.get("type") === "Near Miss" && url.searchParams.get("recordable") === "true" &&
    url.searchParams.get("status") === "open");
  await incidentViews.getByRole("link", { name: "Unresolved reports" }).and(page.locator('[aria-current="page"]')).waitFor();

  await page.goto(base + "/checklist-templates");
  const templateTypes = page.getByRole("group", { name: "Template type" });
  await templateTypes.getByRole("button", { name: "System templates" }).click();
  await templateTypes.getByRole("button", { name: "System templates", pressed: true }).waitFor();
  await page.getByRole("searchbox", { name: "Search checklist templates" }).fill("no-match-design-137");
  await page.getByText("No template names match your search.", { exact: true }).waitFor();

  await page.goto(base + "/dashboard?months=12");
  const dashboardTabs = page.getByRole("tablist", { name: "Dashboard sections" });
  await dashboardTabs.getByRole("tab", { name: "Overview", selected: true }).waitFor();
  await page.getByRole("tabpanel", { name: "Overview" }).getByRole("region", { name: "Key safety indicators" }).waitFor();
  await dashboardTabs.getByRole("tab", { name: "Events & deadlines" }).click();
  await page.waitForURL(url => url.searchParams.get("tab") === "events" && url.searchParams.get("months") === "12");
  const eventsPanel = page.getByRole("tabpanel", { name: "Events & deadlines" });
  const searchEvents = eventsPanel.getByRole("searchbox", { name: "Search events & deadlines" });
  const filterToggle = eventsPanel.getByRole("button", { name: /^Filters/ });
  const eventFilters = eventsPanel.getByRole("group", { name: "Event filters" });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await searchEvents.waitFor();
    await eventFilters.waitFor({ state: "hidden" });
    assert.equal(await filterToggle.getAttribute("aria-expanded"), "false");
    const results = eventsPanel.getByRole("region", { name: "events & deadlines", exact: true });
    assert.ok(await results.evaluate(element => element.getBoundingClientRect().top < window.innerHeight), "An event result or empty state starts in the initial viewport");
    await filterToggle.click();
    await eventFilters.waitFor();
    assert.equal(await filterToggle.getAttribute("aria-expanded"), "true");
    for (const name of ["Event type", "Event period", "Event status", "Event view"]) {
      const select = eventFilters.getByRole("combobox", { name });
      assert.ok(await select.evaluate(element => {
        const label = document.getElementById(element.getAttribute("aria-labelledby").split(" ")[0]);
        const control = element.closest(".MuiOutlinedInput-root");
        return label.getBoundingClientRect().bottom <= control.getBoundingClientRect().top;
      }), name + " label sits above the select");
    }
    const borders = await eventFilters.locator(".MuiOutlinedInput-root").evaluateAll(controls => controls.map(control => [
      getComputedStyle(control).borderTopWidth,
      getComputedStyle(control.querySelector(".MuiOutlinedInput-notchedOutline")).borderTopWidth,
    ]));
    assert.deepEqual(borders, Array.from({ length: 4 }, () => ["0px", "1px"]));
    await filterToggle.click();
  }

  await searchEvents.fill("warehouse");
  await filterToggle.click();
  await eventFilters.getByRole("combobox", { name: "Event type" }).click();
  await page.getByRole("option", { name: "Meeting", exact: true }).click();
  await page.waitForURL(url => url.searchParams.get("eventType") === "Meeting" && url.searchParams.get("eventSearch") === "warehouse");
  await eventsPanel.getByRole("button", { name: "Filters (1)", exact: true }).waitFor();
  await filterToggle.click();
  await eventFilters.waitFor({ state: "hidden" });
  assert.equal(await searchEvents.inputValue(), "warehouse");
  await filterToggle.click();
  await eventFilters.getByRole("button", { name: "Clear event filters" }).click();
  await page.waitForURL(url => !url.searchParams.has("eventType") && url.searchParams.get("eventSearch") === "warehouse");
  await filterToggle.click();

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/dashboard");
    const reportingPeriod = page.getByRole("combobox", { name: "Dashboard reporting period" });
    await reportingPeriod.waitFor();
    assert.deepEqual(await reportingPeriod.evaluate(element => {
      const field = element.closest(".MuiOutlinedInput-root");
      return [getComputedStyle(field).borderTopWidth, getComputedStyle(field.querySelector("fieldset")).borderTopWidth];
    }), ["0px", "1px"], "Overview reporting period has one border");

    await page.getByRole("tab", { name: "Reports & actions" }).click();
    const reportActivity = page.getByRole("region", { name: "Report activity" });
    const assignedWork = page.getByRole("region", { name: "Assigned actions and reviews" });
    const reports = reportActivity.getByRole("group", { name: "Report filters" });
    const actions = assignedWork.getByRole("group", { name: "Action filters" });
    const reportResults = reportActivity.getByRole("region", { name: "reports", exact: true });
    await reportResults.waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.ok(await reportResults.evaluate(element => element.getBoundingClientRect().top < window.innerHeight));
    for (const [section, group, searchName, labels] of [
      [reportActivity, reports, "Search reports", ["Report status", "Report type"]],
      [assignedWork, actions, "Search actions", ["Urgency", "Action type", "Due date", "Source"]],
    ]) {
      const toggle = section.getByRole("button", { name: /^Filters/ });
      await section.getByRole("searchbox", { name: searchName }).waitFor();
      await group.waitFor({ state: "hidden" });
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await toggle.click();
      await group.waitFor();
      for (const name of labels) {
        const select = group.getByRole("combobox", { name });
        assert.ok(await select.evaluate(element => {
          const label = document.getElementById(element.getAttribute("aria-labelledby").split(" ")[0]);
          return label.getBoundingClientRect().bottom <= element.closest(".MuiOutlinedInput-root").getBoundingClientRect().top;
        }), name + " label sits above the select");
      }
      const borders = await group.locator(".MuiOutlinedInput-root").evaluateAll(fields => fields.map(field => [
        getComputedStyle(field).borderTopWidth, getComputedStyle(field.querySelector("fieldset")).borderTopWidth,
      ]));
      assert.deepEqual(borders, Array.from({ length: 4 }, () => ["0px", "1px"]));
      await toggle.click();
    }
    const reportToggle = reportActivity.getByRole("button", { name: /^Filters/ });
    await reportToggle.click();
    for (const name of ["Reported from", "Reported to"]) {
      const date = reports.getByLabel(name, { exact: true });
      assert.ok(await date.evaluate(element => {
        const label = element.labels[0];
        const field = element.closest(".MuiOutlinedInput-root");
        return label.getBoundingClientRect().bottom <= field.getBoundingClientRect().top;
      }), name + " label sits above the date field");
    }
    await reportToggle.click();

    if (width === 390) {
      for (const [section, group, searchName, field, choice, key, value, searchKey, clear] of [
        [reportActivity, reports, "Search reports", "Report type", "Near Miss", "reportType", "Near Miss", "reportSearch", "Clear report filters"],
        [assignedWork, actions, "Search actions", "Due date", "Overdue", "due", "overdue", "actionSearch", "Clear action filters"],
      ]) {
        const search = section.getByRole("searchbox", { name: searchName });
        const toggle = section.getByRole("button", { name: /^Filters/ });
        await search.fill("warehouse");
        await toggle.click();
        await group.getByRole("combobox", { name: field }).click();
        await page.getByRole("option", { name: choice, exact: true }).click();
        await page.waitForURL(url => url.searchParams.get(key) === value && url.searchParams.get(searchKey) === "warehouse");
        await section.getByRole("button", { name: "Filters (1)", exact: true }).waitFor();
        await toggle.click();
        await group.waitFor({ state: "hidden" });
        await toggle.click();
        await group.getByRole("button", { name: clear }).click();
        await page.waitForURL(url => !url.searchParams.has(key) && url.searchParams.get(searchKey) === "warehouse");
        assert.equal(await search.inputValue(), "warehouse");
      }
    }

    await page.goto(base + "/dashboard/performance");
    const performance = page.getByRole("region", { name: "SHEQ performance" });
    await performance.getByRole("searchbox", { name: "Search performance indicators" }).waitFor();
    const borders = await performance.locator(".MuiOutlinedInput-root").evaluateAll(fields => fields.map(field => [
      getComputedStyle(field).borderTopWidth, getComputedStyle(field.querySelector("fieldset")).borderTopWidth,
    ]));
    assert.deepEqual(borders, [["0px", "1px"], ["0px", "1px"]]);
  }
  console.log("Verified single field borders and clear filter labels across the dashboard at three widths.");

  await page.goto(base + "/dashboard/performance?months=12&metricSearch=no-match-overview-137");
  await page.getByText("No indicators match these filters.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Clear performance filters" }).click();
  await page.waitForURL(url => !url.searchParams.has("metricSearch") && url.searchParams.get("months") === "12");


  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 420 : 900 });
    await page.goto(base + "/laboratory-safety");
    const findingStatus = page.getByRole("group", { name: "Finding status" });
    await findingStatus.getByRole("button", { name: "All findings", pressed: true }).waitFor();
    await findingStatus.getByRole("button", { name: "Verified", exact: true }).click();
    await findingStatus.getByRole("button", { name: "Verified", pressed: true }).waitFor();
    await checkPageWidth("laboratory-safety", width, "field-operations");

    await page.goto(base + "/crane-hoist-safety");
    const craneMenu = await openWorkflow("Crane and hoist sections");
    const historyLink = craneMenu.getByRole("menuitem", { name: "Inspection history" });
    assert.ok(await historyLink.evaluate(element => element.offsetHeight >= 44), "Menu items have a 44px touch target");
    await historyLink.focus();
    assert.ok(await historyLink.evaluate(element => element === document.activeElement));
    assert.equal(await historyLink.evaluate(element => getComputedStyle(element).textDecorationLine), "none");
    await historyLink.click();
    await page.waitForURL(url => url.hash === "#history-heading");
    await page.getByRole("heading", { name: "Inspection history", exact: true }).waitFor();
    await checkPageWidth("crane-hoist-safety", width, "field-operations");
  }

  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 420 : 900 });
    await page.goto(base + "/environmental-monitoring");
    const monitoringShortcuts = page.getByRole("group", { name: "Monitoring status shortcuts" });
    const overdue = monitoringShortcuts.getByRole("button", { name: /^Overdue/ });
    await overdue.click();
    await monitoringShortcuts.getByRole("button", { name: /^Overdue/, pressed: true }).waitFor();
    assert.equal(await page.getByLabel("Status", { exact: true }).inputValue(), "overdue");
    await overdue.click();
    assert.equal(await page.getByLabel("Status", { exact: true }).inputValue(), "");
    await checkPageWidth("environmental-monitoring", width, "people-resources");

    await page.goto(base + "/training-competence/she-induction");
    const inductionSections = await openWorkflow("SHE Induction sections");
    await inductionSections.getByRole("menuitem", { name: "Induction guides" }).click();
    await page.getByRole("heading", { name: /Generic SHE Induction guide/ }).waitFor();
    const selectedInduction = await openWorkflow("SHE Induction sections");
    assert.equal(await selectedInduction.getByRole("menuitem", { name: "Induction guides" }).getAttribute("aria-current"), "page");
    await page.keyboard.press("Escape");
    await checkPageWidth("training-competence/she-induction", width, "people-resources");
  }

  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 420 : 900 });
    await page.goto(base + "/ai-recommendations");
    await page.getByRole("link", { name: "Open Mimo chat" }).click();
    await page.waitForURL(url => url.pathname === "/mimo");
    await page.getByRole("form", { name: "Mimo message composer" }).getByRole("textbox", { name: "Message Mimo" }).waitFor();
    await checkPageWidth("mimo", width, "tools-insights");

    await page.goto(base + "/library");
    const librarySearch = page.getByRole("searchbox", { name: "Search Library documents" });
    await librarySearch.fill("no-match-library-137");
    await page.getByText("No documents match your search or category.", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Clear document filters" }).click();
    assert.equal(await librarySearch.inputValue(), "");
    const librarySections = await openWorkflow("Library sections");
    await librarySections.getByRole("menuitem", { name: /Deletion requests/i }).click();
    await page.waitForURL(url => url.searchParams.get("view") === "requests");
    await page.getByRole("heading", { name: /deletion requests/i }).waitFor();
    const libraryMenu = await openWorkflow("Library sections");
    assert.equal(await libraryMenu.getByRole("menuitem", { name: /Deletion requests/i }).getAttribute("aria-current"), "page");
    await page.keyboard.press("Escape");
    await checkPageWidth("library", width, "tools-insights");
  }

  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 420 : 900 });
    await page.goto(base + "/user-management");
    const userFilters = page.getByRole("group", { name: "User filters" });
    const role = userFilters.getByRole("combobox", { name: "Filter users by role" });
    await role.selectOption("visitor");
    assert.equal(await role.inputValue(), "visitor");
    await role.selectOption("");
    await checkPageWidth("user-management", width, "administration");

    await page.goto(base + "/billing");
    const period = page.getByRole("group", { name: "Billing interval" });
    await period.getByRole("button", { name: /Annual/ }).click();
    await period.getByRole("button", { name: /Annual/, pressed: true }).waitFor();
    await period.getByRole("button", { name: "Monthly" }).click();
    await period.getByRole("button", { name: "Monthly", pressed: true }).waitFor();
    await checkPageWidth("billing", width, "administration");
  }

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

  const chatId = randomUUID();
  const savedChatId = randomUUID();
  const messageId = randomUUID();
  const answerId = randomUUID();
  const attachmentId = randomUUID();
  const documentId = randomUUID();
  const createdAt = new Date().toISOString();
  const answer = "## Draft incident narrative\n\nA trolley stopped at the loading bay. The cause still needs verification.";
  const baseChat = { id: chatId, title: "Incident review", pinned: false, archived: false, temporary: true,
    active_leaf: null, generating: null, messages: [], updated_at: createdAt };
  const source = { id: documentId, title: "Loading bay procedure", href: "/library?document=" + documentId, reference: "Library 1" };
  const attachment = { id: attachmentId, chat_id: chatId, filename: "Warehouse notes that have a deliberately long name for mobile.txt",
    kind: "upload", extension: "txt", source_bytes: 100, source_path: null, library_id: null, status: "ready", warning: null };
  let chatReply = baseChat;
  let requestCount = 0;
  let feedbackCount = 0;
  const mockMimo = async route => {
    const endpoint = new URL(route.request().url()).pathname;
    if (endpoint.endsWith("/conversations") && route.request().method() === "POST") {
      assert.equal(route.request().postDataJSON().temporary, true);
      return route.fulfill({ json: { chat: baseChat } });
    }
    if (endpoint.endsWith("/conversations")) {
      return route.fulfill({ json: { chats: [{ ...baseChat, id: savedChatId, title: "Saved incident conversation", temporary: false }] } });
    }
    if (endpoint.endsWith("/conversations/" + savedChatId)) {
      return route.fulfill({ json: { chat: { ...chatReply, id: savedChatId, title: "Saved incident conversation", temporary: false }, files: [attachment] } });
    }
    if (endpoint.endsWith("/feedback")) {
      feedbackCount++;
      assert.equal(route.request().postDataJSON().outcome, "edited");
      return route.fulfill({ json: { ok: true } });
    }
    if (endpoint.endsWith("/respond")) {
      requestCount++;
      const { prompt } = route.request().postDataJSON();
      assert.match(prompt, /Draft the incident narrative/);
      const userMessage = { id: messageId, parentId: null, role: "user", text: prompt, attachments: [attachmentId], status: "complete", createdAt };
      chatReply = { ...baseChat, active_leaf: answerId, messages: [
        userMessage, { id: answerId, parentId: messageId, role: "assistant", text: answer, sources: [source], status: "complete", createdAt },
      ] };
      const frames = [
        { type: "meta", user: userMessage, answerId, title: "Incident review" },
        { type: "stage", text: "Searching workspace…" },
        { type: "delta", text: answer },
        { type: "sources", sources: [source], retrievalState: "complete" },
        { type: "done", status: "complete" },
      ].map(frame => "data: " + JSON.stringify(frame) + "\n\n");
      return route.fulfill({ contentType: "text/event-stream", body: frames.join("") });
    }
    if (endpoint.endsWith("/conversations/" + chatId)) return route.fulfill({ json: { chat: chatReply, files: [attachment] } });
    if (endpoint.endsWith("/attachments/" + attachmentId)) return route.fulfill({ json: { file: { ...attachment, markdown: "Fixture evidence text." } } });
    return route.fulfill({ status: 404, json: { error: "Unexpected request during the Mimo UI check." } });
  };
  await page.route("**/api/mimo/chat/**", mockMimo);
  try {
    await page.goto(base + "/risk-management/incidents/new");
    const descriptionField = page.getByPlaceholder("Provide a detailed description of what happened...");
    const original = "Witness statement provided by the warehouse supervisor.";
    await descriptionField.fill(original);
    await page.getByRole("button", { name: "Draft an incident report", exact: true }).click();
    const assistance = page.getByRole("dialog", { name: "Incident reporting · Ask Mimo" });
    await assistance.waitFor();
    for (const width of [320, 360, 390, 768, 1024, 1440, 320]) {
      const height = width === 320 ? 420 : 900;
      await page.setViewportSize({ width, height });
      const viewportFit = await assistance.evaluate(async dialog => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return { bounds: dialog.getBoundingClientRect().toJSON(), width: innerWidth, height: innerHeight };
      });
      const { bounds, width: availableWidth, height: availableHeight } = viewportFit;
      assert.ok(bounds.width > 0 && bounds.height > 0 && bounds.top >= -1 && bounds.left >= -1 &&
        bounds.right <= availableWidth + 1 && bounds.bottom <= availableHeight + 1, `Mimo dialog at ${width}px: ${JSON.stringify(viewportFit)}`);
      await checkPageWidth("incident Mimo dialog", width, "dark");
    }
    const composer = assistance.getByRole("textbox", { name: "Message Mimo" });
    assert.match(await composer.inputValue(), new RegExp(original));
    await assistance.getByRole("button", { name: "Send message" }).click();
    await assistance.getByRole("heading", { name: "Draft incident narrative" }).waitFor();
    assert.equal(requestCount, 1);
    assert.equal(await descriptionField.inputValue(), original, "Generation must leave the incident draft untouched");
    assert.equal(await assistance.getByRole("button", { name: "Feedback", exact: true }).count(), 0);
    await assistance.getByText("1 workspace source", { exact: true }).click();
    assert.equal(await assistance.getByRole("link", { name: /Loading bay procedure/ }).getAttribute("href"), source.href);
    await assistance.getByRole("button", { name: "Preview " + attachment.filename }).click();
    const preview = page.getByRole("dialog", { name: attachment.filename });
    await preview.getByText("Fixture evidence text.").waitFor();
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await assistance.getByRole("button", { name: "Response actions" }).click();
    await page.getByRole("menuitem", { name: "Regenerate response" }).waitFor();
    await page.keyboard.press("Escape");
    await assistance.getByRole("button", { name: "Review for form" }).click();
    const review = assistance.getByRole("textbox", { name: "Review incident description" });
    assert.ok((await review.inputValue()).includes(original));
    const reviewed = original + " The trolley stopped at the loading bay.";
    await review.fill(reviewed);
    await assistance.getByRole("button", { name: "Apply to form" }).click();
    await assistance.waitFor({ state: "hidden" });
    assert.equal(await descriptionField.inputValue(), reviewed);
    assert.equal(new URL(page.url()).pathname, "/risk-management/incidents/new");
    await page.goto(base + "/mimo");
    await page.getByRole("button", { name: "Conversations", exact: true }).click();
    const conversations = page.getByRole("dialog", { name: "Conversations" });
    await conversations.getByRole("button", { name: "Saved incident conversation", exact: true }).click();
    await conversations.waitFor({ state: "hidden" });
    await page.waitForURL(url => url.searchParams.get("chat") === savedChatId);
    const response = page.getByRole("article", { name: "Mimo response" });
    await response.getByRole("button", { name: "Feedback", exact: true }).click();
    const feedback = page.getByRole("dialog", { name: "Rate suggestion" });
    await feedback.getByLabel("Outcome").selectOption("edited");
    await feedback.getByRole("button", { name: "Save feedback", exact: true }).click();
    await response.getByRole("button", { name: "Update feedback", exact: true }).waitFor();
    assert.equal(feedbackCount, 1);
    await page.getByRole("button", { name: "Mimo", exact: true }).click();
    await page.getByRole("menuitem", { name: "Manage memory", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    console.log("Verified Mimo at six widths, temporary chat, attachment preview, citations, review and apply, saved conversations and one feedback control.");
  } finally {
    await page.unroute("**/api/mimo/chat/**", mockMimo);
  }

  const routineNotice = { id: randomUUID(), title: "Routine workshop update", message: "Routine fixture content", category: "other", priority: "routine", published_at: yesterday };
  const urgentNotice = { id: randomUUID(), title: "Urgent loading bay notice", message: "Urgent fixture content for in-place reading.", category: "safety", priority: "urgent", published_at: yesterday };
  const mockNotices = route => route.fulfill({ json: [routineNotice, urgentNotice] });
  await page.route("**/rest/v1/she_notices?*", mockNotices);
  try {
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 420 : 900 });
      await page.goto(base + "/user-management");
      const userSearch = page.getByRole("searchbox", { name: "Search users by name or email" });
      await userSearch.fill("No matching person");
      await page.getByText("No users match your search", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Clear search" }).click();
      assert.equal(await userSearch.inputValue(), "");
      await checkPageWidth("user-management", width, "dark");

      await page.getByRole("button", { name: /^Open notifications/ }).click();
      const centre = page.getByRole("dialog", { name: "Notifications" });
      const notices = centre.getByRole("region", { name: /^SHE notices/ });
      const urgent = notices.getByRole("button", { name: new RegExp(urgentNotice.title) });
      await urgent.waitFor();
      assert.deepEqual(await notices.getByRole("heading", { level: 4 }).allTextContents(), ["Urgent", "Routine"]);
      const markAll = notices.getByRole("button", { name: "Mark all as read" });
      if (await markAll.isEnabled()) await markAll.click();
      assert.equal(await urgent.getAttribute("aria-expanded"), "false");
      assert.equal(await centre.getByText(urgentNotice.message, { exact: true }).isVisible(), false);
      await urgent.click();
      await centre.getByText(urgentNotice.message, { exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/user-management");
      const bounds = await centre.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1 && bounds.y >= 0 && bounds.y + bounds.height <= (width === 320 ? 421 : 901));
      await centre.getByRole("button", { name: "Close notifications", exact: true }).click();
    }
  } finally {
    await page.unroute("**/rest/v1/she_notices?*", mockNotices);
  }

  await page.goto(base + "/records/incidents/" + reportId);
  const document = page.getByRole("article", { name: /incident.*document/i });
  await document.getByText(reportTitle, { exact: true }).first().waitFor();
  await page.emulateMedia({ media: "print" });
  assert.equal(await document.isVisible(), true);
  assert.equal(await page.getByRole("button", { name: /^Open notifications/ }).isVisible(), false);
  await page.emulateMedia({ media: "screen" });

  await page.evaluate(() => window.dispatchEvent(new Event("sheiqpro:generate-report")));
  const reportDialog = page.getByRole("dialog", { name: "Management report", exact: true });
  await reportDialog.getByLabel("From (UTC)", { exact: true }).fill(yesterday.slice(0, 10));
  await reportDialog.getByRole("button", { name: "Preview source counts" }).click();
  const preview = reportDialog.getByRole("article", { name: "Management report preview" });
  await preview.getByText(reportTitle, { exact: true }).waitFor();
  const [pdf] = await Promise.all([page.waitForEvent("download"), reportDialog.getByRole("button", { name: "Download PDF" }).click()]);
  assert.equal(pdf.suggestedFilename(), "SHEiQpro-management-report.pdf");
  const bytes = readFileSync(await pdf.path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(bytes.includes(Buffer.from(reportTitle)), "The downloaded PDF contains the source record");
  console.log("Verified administration and notification states at six widths, record printing and management PDF contents.");

  for (const [route, destination] of [["workspace", "/settings"], ["document-ai", "/library"]]) {
    await page.goto(base + "/" + route);
    await page.waitForURL(url => url.pathname === destination);
    visited.add(route);
  }
  await page.setViewportSize({ width: 390, height: 680 });
  const workflowMenus = {
    "dashboard": "Frequent tasks",
    "she-notifications": "SHE notifications sections",
    "risk-management": "Risk Management sections",
    "sheq-audit": "SHEQ Audit sections",
    "she-meetings": "SHE Meetings & Programs sections",
    "checklist-templates": "Checklist Templates sections",
    "laboratory-safety": "Laboratory Safety sections",
    "crane-hoist-safety": "Crane and hoist sections",
    "contractor-safety": "Contractor Safety sections",
    "permit-to-work": "Permit to Work sections",
    "job-cards": "Job Cards sections",
    "emergency-preparedness": "Emergency Preparedness sections",
    "ppe-management": "PPE Management sections",
    "training-competence": "Training & Competence sections",
    "maintenance": "Asset Maintenance sections",
    "health-monitoring": "Health Monitoring sections",
    "environmental-monitoring": "Environmental monitoring sections",
    "ai-recommendations": "Ask Mimo sections",
    "library": "Library sections",
    "user-management": "User Management sections",
    "settings": "Settings sections",
    "billing": "Billing sections"
  };
  for (const [route, title] of Object.entries(workflowMenus)) {
    await page.goto(base + "/" + route);
    if (route === "settings") {
      await page.getByRole("button", { name: "Use these settings and continue", exact: true }).click();
      await page.waitForURL(url => url.pathname !== "/settings");
      await page.goto(base + "/settings");
    }
    const trigger = page.getByRole("navigation", { name: title, exact: true }).getByRole("button", { name: title, exact: true });
    await trigger.waitFor();
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    const menu = await openWorkflow(title);
    assert.ok(await menu.getByRole("group").count(), route + " has a named workflow group");
    assert.ok(await menu.getByRole("menuitem").count(), route + " has workflow destinations");
    const box = await menu.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 390, route + " menu fits the phone viewport");
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
  }
  console.log("Verified compact workflow menus across all 22 modules.");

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
