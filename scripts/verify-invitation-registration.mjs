// Synthetic users only: exercise the production invitation page without signing in.
import {build} from "esbuild";
import {createRequire} from "node:module";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const {chromium}=createRequire(join(process.env.CRANE_BROWSER_DIR??process.cwd(),"package.json"))("playwright");
const dir=await mkdtemp(join(tmpdir(),"invitation-flow-"));
let browser,server;
try{
 await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`import React from'react';import{createRoot}from'react-dom/client';import Page from'./src/app/(auth)/join/page';window.__calls=[];window.__navigate=path=>window.__destination=path;createRoot(document.getElementById('root')).render(<Page/>);`},bundle:true,outfile:join(dir,"app.js"),platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},plugins:[{name:"fixtures",setup(b){
  const mocks={
   "@/contexts/auth-context":`export function useAuth(){const mode=new URLSearchParams(location.search).get('mode');return{isAuthenticating:false,user:mode==='anonymous'?null:{uid:'test',email:mode==='wrong'?'other@example.com':'invited@example.com'},signOutUser:async()=>{window.__signedOut=true}}}`,
   "@tanstack/react-query":`export function useQueryClient(){return{clear:()=>{window.__cleared=true}}}`,
   "@/lib/supabase/client":`export function getSupabase(){return{rpc:async(name,args)=>{window.__calls.push({name,args});return{error:new URLSearchParams(location.search).get('mode')==='failure'?{message:'Invitation has expired'}:null}}}}`
  };
  b.onResolve({filter:/^(?:@\/contexts\/auth-context|@tanstack\/react-query|@\/lib\/supabase\/client)$/},args=>({path:args.path,namespace:"fixture"}));
  b.onLoad({filter:/.*/,namespace:"fixture"},args=>({contents:mocks[args.path],loader:"tsx",resolveDir:process.cwd()}));
  b.onLoad({filter:/[\\/]join[\\/]page.tsx$/},async args=>({contents:(await readFile(args.path,"utf8")).replaceAll("location.assign(path)","window.__navigate(path)").replaceAll("location.replace(WORKSPACE_ENTRY_PATH)","window.__navigate(WORKSPACE_ENTRY_PATH)"),loader:"tsx"}));
 }}]});
 execFileSync(process.execPath,["node_modules/tailwindcss/lib/cli.js","-i","src/app/globals.css","-o",join(dir,"app.css")],{stdio:"inherit"});
 const js=await readFile(join(dir,"app.js")),css=await readFile(join(dir,"app.css"));
 server=createServer((req,res)=>{res.setHeader("Content-Type",req.url==="/app.js"?"text/javascript":req.url==="/app.css"?"text/css":"text/html");res.end(req.url==="/app.js"?js:req.url==="/app.css"?css:'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body><div id="root"></div><script src="/app.js"></script></body></html>')});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));browser=await chromium.launch({headless:true});
 const page=await browser.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const url="http://127.0.0.1:"+server.address().port;
 for(const dark of [false,true])for(const width of [320,360,390,768,1024,1440]){
  await page.setViewportSize({width,height:width===320?420:760});
  await page.goto(url+"?mode=anonymous&token=synthetic");
  await page.evaluate(d=>{sessionStorage.clear();document.documentElement.classList.toggle("dark",d)},dark);await page.reload();await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);
  await page.getByRole("button",{name:"Accept invitation",exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__calls.length),0);
  await page.getByRole("button",{name:"Create account",exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__destination),"/sign-up");
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("sheiq-invitation-ready")),"synthetic");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.goto(url+"?mode=registered");
 await page.waitForFunction(()=>!!window.__destination);
 assert.equal(await page.evaluate(()=>window.__calls.length),1);
 assert.equal(await page.evaluate(()=>window.__calls[0].args.token),"synthetic");
 assert.equal(await page.evaluate(()=>sessionStorage.getItem("sheiq-invitation")),null);
 await page.goto(url+"?mode=wrong&token=next");
 await page.getByRole("button",{name:"Accept invitation",exact:true}).click();
 await page.getByText(/Currently signed in as other@example.com/).waitFor();
 await page.getByRole("button",{name:"Switch account and register",exact:true}).click();
 assert.ok(await page.evaluate(()=>window.__signedOut));
 assert.equal(await page.evaluate(()=>window.__destination),"/sign-up");
 await page.goto(url+"?mode=failure");await page.getByRole("alert").waitFor();
 assert.equal(await page.evaluate(()=>sessionStorage.getItem("sheiq-invitation")),"next");
 assert.deepEqual(errors,[]);
 console.log("PASS accept before registration, resume once, account switching, retained failed invitation, six widths and both themes");
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
