import test from "node:test";
import assert from "node:assert/strict";
import { handleMcp, validMcpClaims, MCP_RESOURCE } from "../src/lib/mcp/protocol";
import { externalTasks, externalPrompt, parseExternalDraft } from "../src/ai/external-tasks";
import { postSignInPath } from "../src/lib/auth/google-oauth";
const access = async () => ({ search: async (query:string) => ({ results: [{ id:"incidents:one",title:query,url:"https://sheiqpro.com/records/incidents/one" }] }), fetch: async (id:string) => ({ id,text:"Record",title:"Record",url:"https://sheiqpro.com/records/incidents/one" }) });
const request = (method:string, params?:unknown) => new Request(MCP_RESOURCE, { method:"POST",headers:{authorization:"Bearer test", "content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}) });
test("MCP refuses anonymous, invalid tokens and untrusted origins",async()=>{
 assert.equal((await handleMcp(new Request(MCP_RESOURCE),access)).status,401);
 assert.equal((await handleMcp(request("tools/list"),async()=>{throw Error("expired");})).status,401);
 const bad=new Request(request("tools/list"),{headers:{authorization:"Bearer test","content-type":"application/json",origin:"https://untrusted.example"}});
 assert.equal((await handleMcp(bad,access)).status,403);
});
test("MCP exposes read tools and prompts but refuses record mutations",async()=>{
 const init=await (await handleMcp(request("initialize",{protocolVersion:"2025-06-18"}),access)).json();assert.equal(init.result.protocolVersion,"2025-06-18");
 const list=await (await handleMcp(request("tools/list"),access)).json();assert.deepEqual(list.result.tools.map((t:any)=>t.name),["search","fetch","prepare_draft"]);
 const bad=await (await handleMcp(request("tools/call",{name:"write_record",arguments:{}}),access)).json();assert.equal(bad.error.code,-32602);
 const good=await (await handleMcp(request("tools/call",{name:"search",arguments:{query:"spill"}}),access)).json();assert.equal(JSON.parse(good.result.content[0].text).results[0].id,"incidents:one");
 const prompts=await (await handleMcp(request("prompts/list"),access)).json();assert.equal(prompts.result.prompts.length,11);
});
test("MCP limits malformed input and validates audience, role and user binding",async()=>{
 const claims={sub:"one",aud:MCP_RESOURCE,role:"sheiq_mcp_reader",client_id:"assistant"};assert.equal(validMcpClaims(claims,"one"),true);
 for(const overrides of [{aud:"authenticated"},{sub:"other"},{role:"authenticated"},{client_id:""}])assert.equal(validMcpClaims({...claims,...overrides},"one"),false);
 const bad=await (await handleMcp(request("tools/call",{name:"fetch",arguments:{id:"medicalTestRecords:../../secret"}}),access)).json();assert.equal(bad.error.code,-32602);
 const huge=new Request(MCP_RESOURCE,{method:"POST",headers:{authorization:"Bearer test","content-type":"application/json"},body:"x".repeat(65537)});assert.equal((await handleMcp(huge,access)).status,413);
});
test("external drafts preserve all task contracts and require valid imported JSON",()=>{
 for(const name of Object.keys(externalTasks) as (keyof typeof externalTasks)[]) {
   assert.ok(externalPrompt(name,{activityDescription:"packing"}).includes("Supplied context"));
   assert.ok(parseExternalDraft(name,JSON.stringify(externalTasks[name].example)));
 }
 assert.throws(()=>parseExternalDraft("identifyHazards",'{"wrong":"field"}'));
 assert.throws(()=>externalPrompt("askMimo","x".repeat(12001)));
 assert.equal(postSignInPath(null,"/oauth/consent?authorization_id=abc-123"),"/oauth/consent?authorization_id=abc-123");
 assert.equal(postSignInPath(null,"https://attacker.example"),"/workspace");
});
