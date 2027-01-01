// Render the actual SHE Induction UI with synthetic providers. No sign-in, storage or AI calls.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const { chromium } = createRequire(join(process.env.CRANE_BROWSER_DIR ?? process.cwd(), "package.json"))("playwright");
const dir = await mkdtemp(join(tmpdir(), "she-induction-"));
const fixture = `const future=new Date(Date.now()+86400000).toISOString();const sessions=[{id:'session-1',officer_id:'officer',officer_name:'SHE Officer',starts_at:future,duration_minutes:60,capacity:20,reserved_seats:2,location:'Training room with a long workplace location name',notes:'Bring site-required PPE and meet the instructor at reception.',status:'Open',guide_title:'Generic SHE Induction'}];const guide={id:'guide-1',title:'Custom induction guide with a longer title',status:'draft',content:'# Custom site guide\\n\\n'+('Review the actual source arrangements before publication. '.repeat(8)),review_notes:'Confirm the assembly point and emergency contacts.',source_filename:'source-guide.docx',version:1};const bookings=[{id:'booking-1',organization_id:'workspace',requested_by:'requester',requester_name:'Requester',audience:'Contractor',participant_names:['Contractor attendee with a longer name'],company:'Contractor company',requested_at:future,duration_minutes:60,location:sessions[0].location,notes:'Use visitor reception.',status:'Requested',version:1,officer_id:'officer',officer_name:'SHE Officer',confirmed_at:null,guide_id:null,guide_snapshot:null,guide_title:null,attendance:[],history:[],created_at:new Date().toISOString()}];`;
const mocks = {
  "@tanstack/react-query": `import{useState}from'react';${fixture}export function useQuery(){const starter=new URLSearchParams(location.search).get('plan')==='starter';return{data:{officers:[{id:'officer',name:'SHE Officer'}],sessions,guides:starter?[]:[guide],bookings},isSuccess:true,isPending:false,isError:false,refetch:async()=>{}}}export function useQueryClient(){return{invalidateQueries:async()=>{}}}export function useMutation(options){const[error,setError]=useState(null);return{isPending:false,isError:!!error,error,mutateAsync:async(operation)=>{try{const result=await options.mutationFn(operation);await options.onSuccess?.(result);return result;}catch(error){setError(error);throw error;}}}}`,
  "@/contexts/auth-context": `export function useAuth(){const role=new URLSearchParams(location.search).get('role')||'she_officer';return{user:{uid:role==='she_officer'?'officer':'requester'},userProfile:{role,id:role==='she_officer'?'officer':'requester',organizationId:'workspace'}}}`,
  "@/lib/billing/use-billing-plan": `export function useBillingPlan(){return{plan:new URLSearchParams(location.search).get('plan')==='starter'?'individual_starter':'individual_professional',blocksStarterBulkExport:new URLSearchParams(location.search).get('plan')==='starter'}}`,
  "@/lib/supabase/client": `export const db={client:{rpc:async(name,input)=>{window.__lastRpc={name,input};return{error:new Error('Synthetic failure: records remain available for retry.')}},auth:{getSession:async()=>({data:{session:null}})}}};`,
  "next/navigation": `export function useRouter(){return{push:()=>{}}}`,
  "next/link": `import React from'react';export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
};
let browser,server;
try{
  await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`import React from'react';import{createRoot}from'react-dom/client';import{SheInductionWorkspace}from'./src/components/training-competence/she-induction';createRoot(document.getElementById('root')).render(<SheInductionWorkspace/>);`},bundle:true,outfile:join(dir,'app.js'),platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'synthetic',setup(b){b.onResolve({filter:/^(?:@tanstack\/react-query|@\/contexts\/auth-context|@\/lib\/billing\/use-billing-plan|@\/lib\/supabase\/client|next\/(?:navigation|link))$/},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:process.cwd()}));}}]});
  execFileSync(process.execPath,['node_modules/tailwindcss/lib/cli.js','-i','src/app/globals.css','-o',join(dir,'app.css')],{stdio:'inherit'});
  const js=await readFile(join(dir,'app.js')),css=await readFile(join(dir,'app.css'));
  server=createServer((req,res)=>{const script=req.url==='/app.js',style=req.url==='/app.css';res.setHeader('Content-Type',script?'text/javascript':style?'text/css':'text/html');res.end(script?js:style?css:'<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body class="bg-background p-4 text-foreground"><div id="root"></div><script src="/app.js"></script></body></html>');});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}`;browser=await chromium.launch({headless:true});const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  async function selectWorkflow(name) {
    await page.getByRole('button', { name: 'SHE Induction sections', exact: true }).click();
    await page.getByRole('menu', { name: 'SHE Induction sections', exact: true }).getByRole('menuitem', { name, exact: true }).click();
  }
  await page.goto(url);await page.getByRole('heading',{name:'SHE Induction',exact:true}).waitFor();
  for(const tab of ['Bookings','Scheduled sessions','Book SHE induction','Induction guides']){
    await selectWorkflow(tab);await page.locator('details').evaluateAll(nodes=>nodes.forEach(n=>n.open=true));
    for(const dark of [false,true]){await page.evaluate(dark=>document.documentElement.classList.toggle('dark',dark),dark);for(const width of [320,360,390,768,1024,1440]){await page.setViewportSize({width,height:760});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${tab} ${width}px ${dark?'dark':'light'} overflows`);}}
    console.log(`PASS ${tab}: six widths in both themes`);
  }
  await selectWorkflow('Book SHE induction');await page.setViewportSize({width:320,height:420});
  await page.getByLabel('Choose a scheduled SHE induction session',{exact:true}).selectOption('session-1');await page.getByLabel('Participant names (one per line, up to 100)',{exact:true}).fill('Person One\nPerson Two');
  await page.getByRole('button',{name:'Request SHE induction',exact:true}).click();await page.getByRole('alert').filter({hasText:'Synthetic failure'}).waitFor();assert.equal(await page.getByLabel('Participant names (one per line, up to 100)',{exact:true}).inputValue(),'Person One\nPerson Two');
  assert.equal(await page.evaluate(()=>window.__lastRpc.name),'request_she_induction');assert.equal(await page.evaluate(()=>window.__lastRpc.input.input.sessionId),'session-1');
  await selectWorkflow('Bookings');await page.locator('details').first().evaluate(n=>n.open=true);await page.getByLabel('Response / attendance note',{exact:true}).fill('Confirmed by the assigned officer');await page.getByRole('button',{name:'Confirm booking',exact:true}).click();assert.equal(await page.evaluate(()=>window.__lastRpc.input.action),'confirm');
  await page.goto(url+'/?role=she_rep&plan=starter');await selectWorkflow('Induction guides');await page.getByRole('heading',{name:'Generic SHE Induction guide - included on Starter',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Upload and generate custom guide',exact:true}).count(),0);
  await selectWorkflow('Scheduled sessions');assert.equal(await page.getByRole('button',{name:'Publish scheduled session',exact:true}).count(),0);await selectWorkflow('Bookings');await page.locator('details').first().evaluate(n=>n.open=true);assert.equal(await page.getByRole('button',{name:'Confirm booking',exact:true}).count(),0);
  await page.goto(url+'/?role=visitor');await page.getByText('Your role cannot access induction bookings. Ask your host to book your visit.',{exact:true}).waitFor();assert.equal(await page.locator('form').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS scheduled selection, retained booking, officer response, Starter generic guide, role restrictions and short-height actions');
}finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
