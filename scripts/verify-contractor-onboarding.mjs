// Production components with synthetic records only; no account, database or AI requests.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR ?? process.cwd(), "package.json"))("playwright");
const directory = await mkdtemp(join(tmpdir(), "contractor-onboarding-"));
const fixtures = `
export const contractors=['Onboarding','Ongoing','Pending handover','Complete',undefined].map((status,i)=>({id:'contractor-'+i,userId:'owner',organizationId:'workspace',companyName:'Company '+i+' with a long name for responsive checks',contactPerson:'Responsible person',tradeOrService:'Electrical and mechanical work',vettingStatus:'Approved',inductionCompleted:true,inductionDate:'2026-01-01T08:00:00Z',documents:[],jobStatus:status,jobStatusVersion:status?1:0,jobOnboarding:{},jobStatusHistory:[]}));
`;
const mocks = {
  "@tanstack/react-query": `import{useState}from'react';${fixtures} export function useQuery(options){const key=options.queryKey[0];return{data:key==='linked-record'?undefined:['contractors','contractor-onboarding'].includes(key)?contractors:[],isLoading:false,isPending:false,isSuccess:true,isError:false,refetch:async()=>{}}}export function useQueryClient(){return{invalidateQueries:async()=>{}}}export function useMutation(options){const[error,setError]=useState(null);const run=async(input)=>{try{const value=await options.mutationFn(input);await options.onSuccess?.(value);return value;}catch(error){setError(error);throw error;}};return{isPending:false,isSuccess:false,isError:!!error,error,mutateAsync:run,mutate:input=>void run(input).catch(()=>{})};}`,
  "@/contexts/auth-context": `export function useAuth(){return{user:{uid:'owner'},userProfile:{role:new URLSearchParams(location.search).get('role')||'admin',organizationId:'workspace'}}}`,
  "next/navigation": `export function useRouter(){return{push:url=>window.__navigated=url}}export function useSearchParams(){return new URLSearchParams(location.search)}export function usePathname(){return location.pathname}`,
  "next/link": `import React from'react';export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
  "next/image": `import React from'react';export default function Image(props){return <img {...props}/>}`,
  "@/lib/supabase/client": `export const db={client:{rpc:async()=>({error:new Error('Synthetic connection failure: your onboarding draft remains available for retry.')})}};export const storage={};`,
  "@/lib/supabase/records": `export{Timestamp}from'./src/lib/supabase/serialization';export const RECORD_MUTATION_EVENT='synthetic';export const collection=()=>{};export const getDoc=async()=>({exists:()=>false});export const getDocs=()=>{};export const query=()=>{};export const where=()=>{};export const orderBy=()=>{};export const doc=()=>{};export const deleteDoc=()=>{};`,
  "@/lib/supabase/storage": `export const ref=()=>{};export const deleteObject=async()=>{};export const getDownloadURL=async()=>'';`,
};
let server, browser;
try {
  await build({ stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `import React from'react';import{createRoot}from'react-dom/client';import{ContractorOnboardingWorkspace}from'./src/components/contractor-safety/contractor-onboarding';import{SafetyRegisters}from'./src/components/contractor-safety/safety-registers';const mode=new URLSearchParams(location.search).get('view');createRoot(document.getElementById('root')).render(mode==='register'?<SafetyRegisters recordView="contractors"/>:<ContractorOnboardingWorkspace contractorId={mode==='index'?undefined:mode==='handover'?'contractor-2':'contractor-0'}/>);` }, bundle: true, outfile: join(directory, "app.js"), platform: "browser", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "synthetic-providers", setup(b) {
    b.onResolve({ filter: /^(?:@tanstack\/react-query|@\/contexts\/auth-context|next\/(?:navigation|link|image)|@\/lib\/supabase\/(?:client|records|storage))$/ }, args => ({ path: args.path, namespace: "synthetic" }));
    b.onLoad({ filter: /.*/, namespace: "synthetic" }, args => ({ contents: mocks[args.path], loader: "tsx", resolveDir: process.cwd() }));
  } }] });
  execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "src/app/globals.css", "-o", join(directory, "app.css")], { stdio: "inherit" });
  const js = await readFile(join(directory, "app.js")), css = await readFile(join(directory, "app.css"));
  server = createServer((req, res) => { const script = req.url === "/app.js", style = req.url === "/app.css"; res.setHeader("Content-Type", script ? "text/javascript" : style ? "text/css" : "text/html"); res.end(script ? js : style ? css : '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body class="bg-background p-4 text-foreground"><div id="root"></div><script src="/app.js"></script></body></html>'); });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage(); const errors = []; page.on("pageerror", error => errors.push(error.message));
  for (const view of ["index", "detail", "handover", "register"]) {
    await page.goto(url + "/?view=" + view); await page.locator("h1").waitFor();
    for (const dark of [false, true]) {
      await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), dark);
      for (const width of [320, 360, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 760 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${view} ${width}px ${dark ? "dark" : "light"}: horizontal overflow`);
      }
    }
    console.log(`PASS ${view}: six required widths in both themes`);
  }
  await page.getByRole("combobox", { name: "Filter contractor job status" }).selectOption("Ongoing");
  assert.equal(await page.getByRole("rowheader", { name: /Company 1/ }).count(), 1);
  assert.equal(await page.getByRole("rowheader", { name: /Company 0/ }).count(), 0);
  await page.setViewportSize({ width: 320, height: 420 });
  const contractorName = page.getByRole("rowheader", { name: /Company 1/ }).getByRole("button");
  await contractorName.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").waitFor();
  const dialog = await page.getByRole("dialog").boundingBox(); assert.ok(dialog && dialog.height <= 420, "contractor detail dialog exceeds short viewport");
  const close = page.getByRole("button", { name: "Close", exact: true }).last(); await close.scrollIntoViewIfNeeded(); assert.ok(await close.isVisible()); await close.click();
  await page.goto(url + "/?view=detail"); await page.setViewportSize({ width: 320, height: 420 });
  await page.getByLabel("Scope of work", { exact: true }).fill("Retained scope after an unavailable connection");
  await page.getByRole("button", { name: "Save onboarding draft", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Synthetic connection failure" }).waitFor();
  assert.equal(await page.getByLabel("Scope of work", { exact: true }).inputValue(), "Retained scope after an unavailable connection");
  await page.getByRole("button", { name: "Complete onboarding and mark Ongoing" }).click();
  await page.getByRole("alert").filter({ hasText: "Complete these requirements" }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(url + "/?view=handover"); await page.getByLabel("New job status", { exact: true }).selectOption("Complete");
  assert.equal(await page.getByLabel("Handover received by", { exact: true }).getAttribute("required"), "");
  assert.equal(await page.getByLabel("Handover acceptance reference", { exact: true }).getAttribute("required"), "");
  await page.getByRole("button", { name: "Save job status", exact: true }).scrollIntoViewIfNeeded();
  assert.ok(await page.getByRole("button", { name: "Save job status", exact: true }).isVisible());
  await page.goto(url + "/?view=detail&role=she_rep"); await page.getByText("Only Admin and SHE Officer may prepare onboarding or update job stages.", { exact: true }).waitFor(); assert.equal(await page.locator("form").count(), 0);
  await page.goto(url + "/?view=detail&role=visitor"); await page.getByText("Your role cannot access contractor onboarding.", { exact: true }).waitFor(); assert.equal(await page.locator("form").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS register status filtering, retained draft, validation, handover acceptance fields, short-height actions and role presentation");
} finally { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); await rm(directory, { recursive: true, force: true }); }
