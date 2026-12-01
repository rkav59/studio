import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTaskInput, MAX_AI_DOCUMENT_BYTES, MAX_AI_DOCUMENT_TEXT_BYTES } from '../src/ai/document-input';
import { generateOpenAiDraft } from '../src/ai/openai-provider';
import { handleOpenAiDraft } from '../src/ai/openai-handler';

const base={fieldLabel:'Activity description',maxCharacters:200};
const pdf=Buffer.from('%PDF-1.4\nTEST ONLY\n%%EOF').toString('base64');
test('extraction accepts bounded text and inline PDFs, rejects ambiguous or malformed sources',()=>{
  assert.doesNotThrow(()=>validateTaskInput('extractDocumentField',{...base,documentText:'TEST ONLY crane lifting'}));
  assert.doesNotThrow(()=>validateTaskInput('extractDocumentField',{...base,pdfBase64:pdf}));
  for(const extra of [{},{documentText:'a',pdfBase64:pdf},{pdfBase64:'bm90IGEgcGRm'},{pdfBase64:'JVBERi0%'},{documentText:'x'.repeat(MAX_AI_DOCUMENT_TEXT_BYTES+1)},{pdfBase64:'A'.repeat(4*Math.ceil(MAX_AI_DOCUMENT_BYTES/3)+4)},{documentText:'a',maxCharacters:5001},{documentText:'a',fileUrl:'https://attacker.invalid/doc'}]) assert.throws(()=>validateTaskInput('extractDocumentField',{...base,...extra}));
  assert.throws(()=>validateTaskInput('askMimo',{request:'x'.repeat(12000)}));
});
test('PDF extraction sends a file to OpenAI with field guidance and no storage',async()=>{
  const result=await generateOpenAiDraft('extractDocumentField',{...base,pdfBase64:pdf},{apiKey:'test',fetcher:async(_url,init)=>{
    const body=JSON.parse(String(init?.body));assert.equal(body.store,false);
    assert.equal(body.input[0].content[1].type,'input_file');
    assert.equal(body.input[0].content[1].file_data,'data:application/pdf;base64,'+pdf);
    assert.match(body.instructions,/only existing information/);
    return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({extractedText:'Crane lifting',found:true,notes:'Source facts only.'})}]}]});
  }});assert.deepEqual(result,{extractedText:'Crane lifting',found:true,notes:'Source facts only.'});
});
test('extraction rejects overlong output and accepts honest no-match results',async()=>{
  const response=(text:string,found=true)=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({extractedText:text,found,notes:''})}]}]});
  await assert.rejects(generateOpenAiDraft('extractDocumentField',{...base,documentText:'TEST ONLY'}, {apiKey:'test',fetcher:async()=>response('x'.repeat(201))}),/invalid draft/);
  assert.deepEqual(await generateOpenAiDraft('extractDocumentField',{...base,documentText:'TEST ONLY'}, {apiKey:'test',fetcher:async()=>response('',false)}),{extractedText:'',found:false,notes:''});
});
test('malformed extraction never reaches paid generation; valid text above 12KB can be extracted',async()=>{
  const req=(input:unknown)=>new Request('https://sheiqpro.com/api/ai/draft',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify({task:'extractDocumentField',input})});
  assert.equal((await handleOpenAiDraft(req({...base,pdfBase64:'bad'}),async()=>assert.fail('must reject first'))).status,400);
  assert.equal((await handleOpenAiDraft(req({...base,documentText:'x'.repeat(18000)}),async()=>({extractedText:'Relevant facts',found:true,notes:''}))).status,200);
});
