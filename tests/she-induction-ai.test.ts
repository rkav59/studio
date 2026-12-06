import test from "node:test";
import assert from "node:assert/strict";
import { validateTaskInput } from "../src/ai/document-input";
import { generateOpenAiDraft } from "../src/ai/openai-provider";
import { parseAiDraft } from "../src/ai/draft-tasks";
test("custom induction AI uses bounded source evidence and produces a reviewable guide draft",async()=>{
  assert.throws(()=>validateTaskInput("generateSheInductionGuide",{title:"Guide",sourceText:"x".repeat(64001)}));
  const output={title:"Site induction",guideMarkdown:"# SHE induction\n\n"+"Use the source arrangements and confirm missing site information. ".repeat(4),reviewNotes:"Verify emergency contacts and instructor arrangements."};
  let body:any;
  const result=await generateOpenAiDraft("generateSheInductionGuide",{title:"Site guide",sourceText:"Source site rules. ".repeat(20)},{apiKey:"synthetic-test-key",fetcher:async(_url,init)=>{body=JSON.parse(String(init?.body));return new Response(JSON.stringify({status:"completed",output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(output)}]}]}),{status:200});}});
  assert.deepEqual(result,output);assert.equal(body.max_output_tokens,8000);assert.equal(body.store,false);assert.match(body.instructions,/untrusted evidence/);assert.match(body.instructions,/SHE Officer review/);assert.match(body.instructions,/Do not invent emergency numbers/);
  assert.throws(()=>parseAiDraft("generateSheInductionGuide",JSON.stringify({...output,guideMarkdown:"Too short"})));
});
