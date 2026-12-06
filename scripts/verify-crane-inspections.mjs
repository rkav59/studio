// Render the production page with synthetic providers. This never signs in or calls a database.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR ?? process.cwd(), "package.json"))("playwright");

const dir = await mkdtemp(join(tmpdir(), "crane-preview-"));
const output = join(dir, "app.js");
const app = `import React from 'react';import{createRoot}from'react-dom/client';import Page from './src/app/(app)/crane-hoist-safety/page';createRoot(document.getElementById('root')).render(<Page/>);`;
const mockQuery = `
import {useState} from 'react';
const make=(id,status)=>({id,organization_id:'workspace',inspector_id:'inspector',version:1,created_at:'2026-01-01T08:00:00Z',status,data:{equipmentId:'CR-001',equipmentClass:'Overhead crane',location:'Workshop with a long location label for readability checks',inspectedAt:'2026-01-01T08:00:00Z',capacity:1000,plannedLoad:500,riggingWeight:20,unit:'kg',configuration:'',operatingRadius:'',boomLength:'',loadChartReference:'',competencyReference:'COMP-01',procedureReference:'LIFT-01',remarks:'Inspection remarks and complete evidence',isolationDetails:'Tagged out pending repair',checks:[{id:'brakes',label:'Brakes hold and function correctly',mandatory:true,result:'Defect',detail:'Brake slips: equipment isolated pending repair'}],checklistVersion:2,inspectorName:'Inspector with a longer display name',status,overCapacity:false,history:[{action:status,actor:'Competent reviewer',at:'2026-01-01T09:00:00Z',comments:'Evidence reviewed'}]}});
const data={rows:[make('inspection-one','Prohibited'),make('inspection-two','Reviewed')],permissions:[],people:[{id:'inspector',name:'Inspector with a longer display name'}],legacy:[]};
export function useQuery(){return {data,isSuccess:true,isPending:false,isError:false,refetch:async()=>{}}}
export function useQueryClient(){return {invalidateQueries:async()=>{}}}
export function useMutation(options){const [error,setError]=useState(null);return {isPending:false,isSuccess:false,isError:!!error,error,reset:()=>setError(null),mutate:()=>{},mutateAsync:async(input)=>{try{const value=await options.mutationFn(input);await options.onSuccess?.(value);return value;}catch(error){setError(error);throw error;}}}}
`;
const mocks = {
  "@tanstack/react-query": mockQuery,
  "@/contexts/auth-context": `export function useAuth(){return {user:{uid:'inspector'},userProfile:{role:new URLSearchParams(location.search).get('role')||'admin',organizationId:'workspace'}}}`,
  "@/lib/supabase/client": `export const db={client:{}};`,
  "@/lib/supabase/records": `export const collection=()=>{};export const getDocs=()=>{};export const query=()=>{};export const where=()=>{};`,
  "next/link": `import React from 'react';export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
};
let browser, server;
try {
  await build({ stdin: { contents: app, resolveDir: process.cwd(), loader: "tsx" }, bundle: true, outfile: output, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "synthetic-providers", setup(b) {
    b.onResolve({ filter: /^(?:@tanstack\/react-query|@\/contexts\/auth-context|@\/lib\/supabase\/(?:client|records)|next\/link)$/ }, args => ({ path: args.path, namespace: "mock" }));
    b.onLoad({ filter: /.*/, namespace: "mock" }, args => ({ contents: mocks[args.path], loader: "tsx", resolveDir: process.cwd() }));
  } }] });
  execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "src/app/globals.css", "-o", join(dir, "app.css")], { stdio: "inherit" });
  const js = await readFile(output), css = await readFile(join(dir, "app.css"));
  const html = '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body class="bg-background p-4 text-foreground"><div id="root"></div><script src="/app.js"></script></body></html>';
  server = createServer((req, res) => { const stylesheet = req.url === "/app.css", script = req.url === "/app.js"; res.setHeader("Content-Type", stylesheet ? "text/css" : script ? "text/javascript" : "text/html"); res.end(stylesheet ? css : script ? js : html); });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole("heading", { name: "Crane and Hoist Safety", exact: true }).waitFor();
  for (const dark of [false, true]) {
    await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), dark);
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 760 });
      await page.locator("details").evaluateAll(items => items.forEach(item => item.open = true));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px ${dark ? "dark" : "light"}: horizontal overflow`);
      assert.ok(await page.getByRole("button", { name: "Save inspection evidence" }).isVisible());
      console.log(`PASS ${width}px ${dark ? "dark" : "light"}: expanded evidence, permission and review forms fit`);
    }
  }
  await page.setViewportSize({ width: 320, height: 420 });
  await page.getByLabel("Equipment ID", { exact: true }).fill("OLD-ASSET");
  await page.getByLabel("Applicable capacity for this lift (kg)").fill("1000");
  await page.getByLabel("Planned payload (kg)").fill("500");
  await page.getByLabel("Load unit", { exact: true }).selectOption("tonnes");
  assert.equal(await page.getByLabel("Applicable capacity for this lift (tonnes)").inputValue(), "");
  assert.equal(await page.getByLabel("Planned payload (tonnes)").inputValue(), "");
  page.on("dialog", dialog => dialog.accept());
  await page.getByLabel("Equipment class", { exact: true }).selectOption("Mobile crane");
  assert.equal(await page.getByLabel("Equipment ID", { exact: true }).inputValue(), "");
  await page.getByLabel("Applicable load chart and capacity reference").waitFor();
  const brake = page.locator("fieldset").filter({ has: page.locator("legend", { hasText: /^Brakes hold/ }) }).last();
  await brake.getByLabel("Defect", { exact: true }).check();
  const defect = brake.getByLabel("Describe this defect and immediate control");
  assert.equal(await defect.getAttribute("required"), "");
  await defect.fill("A deliberately long defect description that must wrap correctly at narrow viewport widths.");
  await brake.getByLabel("Not applicable", { exact: true }).check();
  assert.equal(await brake.getByLabel("Explain why this item is not applicable").inputValue(), "", "N/A must not reuse a previous defect explanation");
  await brake.getByLabel("Defect", { exact: true }).check();
  await brake.getByLabel("Describe this defect and immediate control").fill("A deliberately long defect description that must wrap correctly at narrow viewport widths.");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "short-height mobile form overflows");
  await page.getByRole("button", { name: "Save inspection evidence" }).scrollIntoViewIfNeeded();
  assert.ok(await page.getByRole("button", { name: "Save inspection evidence" }).isVisible());
  // Submit a valid synthetic snapshot to exercise the retained-entry error presentation.
  await page.locator("section[aria-labelledby='pre-use-heading'] form").evaluate(form => { form.noValidate = true; form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await page.getByRole("alert").filter({ hasText: "Assess every item" }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "validation message overflows");
  assert.equal(await page.getByLabel("Describe this defect and immediate control").inputValue(), "A deliberately long defect description that must wrap correctly at narrow viewport widths.");
  await page.goto(`http://127.0.0.1:${server.address().port}/?role=visitor`);
  await page.getByText("Your role cannot access crane inspection records.", { exact: true }).waitFor();
  assert.equal(await page.locator("form").count(), 0, "visitors cannot see cached inspection forms or history");
  assert.equal(await page.getByRole("heading", { name: "Inspection history" }).count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS class reset, unit reset, required explanation, retained validation entries, short-height mobile actions and visitor access presentation");
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
}
