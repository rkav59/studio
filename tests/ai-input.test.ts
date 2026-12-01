import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAiInput } from '../src/ai/input-policy';
import { askMimo } from '../src/ai/flows/mimo';

test('AI bounds input by UTF-8 bytes, including multi-byte text, before generation',()=> {
  assert.doesNotThrow(()=>validateAiInput({summary:'brief summary'}));
  assert.throws(()=>validateAiInput({summary:'x'.repeat(12000)}));
  assert.throws(()=>validateAiInput({summary:String.fromCodePoint(0x754c).repeat(4000)}));
  assert.throws(()=>validateAiInput(undefined));
});
test('legacy server drafting cannot call a hosted model', async()=> {
  await assert.rejects(askMimo({ request: 'Draft a checklist' }, 'old-session'), /authenticated OpenAI/);
});
