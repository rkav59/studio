import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { defaultPreferences } from "../src/lib/workspace-preferences";

const require = createRequire(import.meta.url);
function component(file:string, mocks:Record<string,unknown>, name:string) {
  const source = ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  const module={exports:{} as Record<string,React.ComponentType<any>>};
  new Function("require","module","exports","React",source)((id:string)=>id in mocks?mocks[id]:require(id),module,module.exports,React);
  return module.exports[name];
}
test("first setup offers an enabled completion action with unchanged defaults",()=>{
  const Preferences=component("src/components/settings/preferences-form.tsx",{
    "next/navigation":{useRouter:()=>({replace:()=>{}})},
    "@/contexts/workspace-preferences-context":{useWorkspacePreferences:()=>({save:async()=>{},isSaving:false})},
    "@/lib/billing/use-billing-status":{isIndividualPlan:()=>true,useBillingStatus:()=>({isPending:false,isError:false,data:{plan:"individual_starter"}})},
    "@/lib/billing/feature-flags":{BILLING_ENABLED:true},
    "@/lib/workspace-preferences":require("../src/lib/workspace-preferences")
  },"PreferencesForm");
  const dom=new JSDOM(renderToStaticMarkup(React.createElement(Preferences,{initial:structuredClone(defaultPreferences)})));
  const submit=dom.window.document.querySelector('button[type="submit"]')!;
  assert.equal(submit.textContent?.includes("Use these settings and continue"),true);
  assert.equal(submit.hasAttribute("disabled"),false);
  assert.equal(dom.window.document.querySelector("#hub"),null);
  dom.window.close();
});
test("read-only laboratory visitors reach the finding without editable entry fields",()=>{
  const Laboratory=component("src/app/(app)/laboratory-safety/page.tsx",{
    "next/link":{default:({children,...props}:any)=>React.createElement("a",props,children),__esModule:true},
    "@/components/ui/button":{Button:({children,...props}:any)=>React.createElement("button",props,children)},
    "@tanstack/react-query":{useQuery:()=>({isLoading:false,isError:false,data:[{id:"LAB-1",location:"Test laboratory",hazardDescription:"Blocked exit",labControl:"Remove obstruction",labOwner:"Officer",labDue:"2026-11-30"}]}),useQueryClient:()=>({invalidateQueries:async()=>{}}),useMutation:()=>({isPending:false,isSuccess:false})},
    "@/contexts/auth-context":{useAuth:()=>({user:{uid:"viewer"},userProfile:{role:"visitor"}})},
    "@/lib/supabase/client":{db:{}},
    "@/lib/supabase/records":{}
  },"default");
  const dom=new JSDOM(renderToStaticMarkup(React.createElement(Laboratory)));
  assert.match(dom.window.document.body.textContent??"",/Blocked exit/);
  assert.equal(dom.window.document.querySelectorAll("input,textarea,select").length,0);
  assert.equal([...dom.window.document.querySelectorAll("button")].some(b=>b.textContent==="Record finding"),false);
  dom.window.close();
});

