import assert from "node:assert/strict";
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
const seed = await client.rpc("write_record", {
  collection_name: "ppeItems", record_id: randomUUID(), write_mode: "create",
  payload: { userId: data.user.id, name: itemName, type: "Safety glasses", category: "Eye protection", status: "Active", currentStock: 12, reorderLevel: 3, unit: "pairs" },
});
assert.ifError(seed.error);

const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR, "package.json"))("playwright");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", "3100"], { stdio: "inherit" });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    ready = await fetch(base + "/sign-in").then(r => r.ok).catch(() => false);
    if (!ready) await wait(500);
  }
  assert.ok(ready, "Application server must start");
  browser = await chromium.launch();
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base + "/ppe-management/items");
  await page.waitForURL("**/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(url => !url.pathname.includes("sign-in"));
  const modules = ["risk-management", "health-monitoring", "ppe-management", "she-meetings", "sheq-audit", "training-competence"];
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    const height = width === 320 ? 420 : 900;
    await page.setViewportSize({ width, height });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => localStorage.setItem("theme", value), theme);
      for (const module of modules) {
        await page.goto(base + "/" + module);
        const nav = page.getByRole("navigation", { name: / sections$/ });
        await nav.waitFor();
        assert.equal(await page.locator("html").evaluate(el => el.classList.contains("dark")), theme === "dark");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), module + " overflow at " + width);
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
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, "Dialog exceeds viewport");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      console.log(`PASS authenticated modules, register search and record dialog: ${width}px ${theme}`);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
  await client.auth.signOut();
}
