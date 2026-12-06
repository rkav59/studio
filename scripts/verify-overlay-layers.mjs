// Synthetic invitation dialog: production overlay components, no sign-in or network records.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR ?? process.cwd(), "package.json"))("playwright");
const directory = await mkdtemp(join(tmpdir(), "overlay-layers-"));
let server, browser;
try {
  await build({ stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `
    import React from 'react';import{createRoot}from'react-dom/client';
    import{Dialog,DialogTrigger,DialogContent,DialogTitle,DialogDescription,DialogClose}from'./src/components/ui/dialog';
    import{Select,SelectTrigger,SelectValue,SelectContent,SelectItem}from'./src/components/ui/select';
    import{Popover,PopoverTrigger,PopoverContent}from'./src/components/ui/popover';
    import{DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem}from'./src/components/ui/dropdown-menu';
    function App(){const[role,setRole]=React.useState('visitor');return <Dialog><DialogTrigger>Invite User</DialogTrigger><DialogContent><DialogTitle>Invite New User</DialogTitle><DialogDescription>Enter the user's email and assign them a role.</DialogDescription><label htmlFor="email">Email</label><input id="email" type="email"/><label htmlFor="role">Role</label><Select value={role} onValueChange={setRole}><SelectTrigger id="role"><SelectValue/></SelectTrigger><SelectContent>{['admin','she_officer','authorizer','she_rep','visitor'].map(role=><SelectItem key={role} value={role}>{role.replace('_',' ')}</SelectItem>)}</SelectContent></Select><Popover><PopoverTrigger>Help</PopoverTrigger><PopoverContent><button type="button">Role guidance</button></PopoverContent></Popover><DropdownMenu><DropdownMenuTrigger>Actions</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>Copy invitation</DropdownMenuItem></DropdownMenuContent></DropdownMenu><DialogClose>Cancel</DialogClose></DialogContent></Dialog>};createRoot(document.getElementById('root')).render(<App/>);
  ` }, bundle: true, outfile: join(directory, "app.js"), platform: "browser", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' } });
  execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "src/app/globals.css", "-o", join(directory, "app.css")], { stdio: "inherit" });
  const js = await readFile(join(directory, "app.js")), css = await readFile(join(directory, "app.css"));
  server = createServer((req, res) => { const script = req.url === "/app.js", style = req.url === "/app.css"; res.setHeader("Content-Type", script ? "text/javascript" : style ? "text/css" : "text/html"); res.end(script ? js : style ? css : '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body class="bg-background text-foreground"><div id="root"></div><script src="/app.js"></script></body></html>'); });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  async function unobscured(locator) {
    await locator.waitFor();
    // Wait for opening/closing animations to settle before sampling the hit target.
    await locator.click({ trial: true });
    assert.ok(await locator.evaluate(el => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && el.contains(hit); }), "Popup item is covered by another layer");
  }
  for (const dark of [false, true]) for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 420 : 760 });
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), dark);
    await page.getByRole("button", { name: "Invite User", exact: true }).click();
    const trigger = page.getByRole("combobox", { name: "Role", exact: true });
    await trigger.click();
    const list = page.getByRole("listbox"); await list.waitFor();
    const bounds = await list.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= page.viewportSize().height, "Role list exceeds viewport");
    const admin = page.getByRole("option", { name: "admin", exact: true });
    await admin.scrollIntoViewIfNeeded(); await unobscured(admin); await admin.click();
    assert.equal((await trigger.innerText()).trim(), "admin");
    await trigger.focus(); await page.keyboard.press("ArrowDown");
    await list.waitFor();
    // Radix moves focus after mounting the portal; wait before navigating.
    await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "option");
    await page.keyboard.press("End");
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "visitor");
    await page.keyboard.press("Enter");
    await list.waitFor({ state: "hidden" });
    assert.equal((await trigger.innerText()).trim(), "visitor");
    await trigger.click(); await list.waitFor(); await page.keyboard.press("Escape");
    await list.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "role");
    assert.ok(await trigger.evaluate(el => el === document.activeElement), "Escape must return focus to the selector");
    assert.equal(await page.getByRole("dialog").count(), 1, "Closing the list must preserve the invitation dialog");
    await page.getByRole("button", { name: "Help", exact: true }).click();
    await unobscured(page.getByRole("button", { name: "Role guidance", exact: true }));
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Actions", exact: true }).click();
    const item = page.getByRole("menuitem", { name: "Copy invitation", exact: true });
    await unobscured(item); await item.click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Horizontal overflow");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    console.log(`PASS overlay hit testing, selection, keyboard, focus and dismissal: ${width}px ${dark ? 'dark' : 'light'}`);
  }
  assert.deepEqual(errors, []);
} finally { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); await rm(directory, { recursive: true, force: true }); }

