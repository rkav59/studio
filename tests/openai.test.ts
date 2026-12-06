import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpenAiDraft } from '../src/ai/openai-provider';
import { handleOpenAiDraft } from '../src/ai/openai-handler';
import { draftTasks, type DraftTask } from '../src/ai/draft-tasks';
import { AiDraftError } from '../src/ai/draft-error';
import { openAiOutputFormat } from '../src/ai/openai-schema';

const result = (draft: unknown, status = 'completed') => Response.json({ status, output: [
  { type: 'reasoning', summary: [] },
  { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(draft) }] },
] });

test('all drafting tools accept their output contract through OpenAI', async () => {
  for (const task of Object.keys(draftTasks) as DraftTask[]) {
    const input = task === 'generateSheInductionGuide' ? { title: 'TEST ONLY induction guide', sourceText: 'TEST ONLY: source workplace induction arrangements. '.repeat(5) } : task === 'convertDocument' ? { filename: 'test.pdf', mimeType: 'application/pdf', fileBase64: Buffer.from('%PDF-1.4\nTEST ONLY\n%%EOF').toString('base64') } : task === 'extractDocumentField' ? { fieldLabel: 'Activity', maxCharacters: 500, documentText: 'TEST ONLY warehouse traffic' } : { summary: 'TEST ONLY warehouse traffic' };
    const actual = await generateOpenAiDraft(task, input, {
      apiKey: 'test-secret', fetcher: async (url, init) => {
        assert.equal(url, 'https://api.openai.com/v1/responses');
        assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-secret');
        const body = JSON.parse(String(init?.body));
        assert.equal(body.store, false);
        assert.equal(body.max_output_tokens, task === 'convertDocument' ? 12000 : task === 'generateSheInductionGuide' ? 8000 : 4000);
        assert.equal(body.text.format.type, 'json_schema');
        assert.equal(body.text.format.strict, true);
        assert.equal(body.text.format.name, task);
        assert.ok(init?.signal);
        if (task === 'convertDocument') {
          assert.equal(body.input[0].role, 'user');
          assert.equal(body.input[0].content[1].type, 'input_file');
          assert.equal(body.input[0].content[1].file_data, 'data:application/pdf;base64,' + input.fileBase64);
        } else {
          assert.equal(body.input, JSON.stringify(input));
        }
        return result(draftTasks[task].example);
      },
    });
    assert.deepEqual(actual, draftTasks[task].schema.parse(draftTasks[task].example));
  }
});
test('every strict schema closes objects and requires all declared properties', () => {
  function check(value: unknown) {
    if (!value || typeof value !== 'object') return;
    const schema = value as Record<string, unknown>;
    if (schema.type === 'object') {
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual([...(schema.required as string[])].sort(), Object.keys(schema.properties as object).sort());
    }
    Object.values(schema).forEach(item => Array.isArray(item) ? item.forEach(check) : check(item));
  }
  for (const task of Object.keys(draftTasks) as DraftTask[]) check(openAiOutputFormat(task).schema);
});
test('nullable optional fields from strict output map back to optional app fields', async () => {
  const draft = await generateOpenAiDraft('generateRiskAssessmentSuggestion', { summary: 'TEST ONLY' }, { apiKey: 'test', fetcher: async () => result({
    potentialRisks: 'Vehicle contact', recommendedControls: { elimination: null, substitution: null, engineering: ['Pedestrian barriers'], administrative: [], ppe: null }, suggestedMethod: 'JSA',
  }) });
  assert.deepEqual(draft, { potentialRisks: 'Vehicle contact', recommendedControls: { engineering: ['Pedestrian barriers'], administrative: [] }, suggestedMethod: 'JSA' });
  await assert.rejects(generateOpenAiDraft('askMimo', {}, { apiKey: 'test', fetcher: async () => result({ draft: null }) }), /invalid draft/);
});

test('oversized input and missing credentials never contact OpenAI', async () => {
  const fetcher: typeof fetch = async () => { assert.fail('must not contact provider'); };
  await assert.rejects(generateOpenAiDraft('askMimo', { request: 'x'.repeat(12000) }, { apiKey: 'test', fetcher }), /12 KB/);
  await assert.rejects(generateOpenAiDraft('askMimo', { request: 'test' }, { apiKey: ' ', fetcher }), /not configured/);
});

test('provider errors never disclose provider body or keys', async () => {
  for (const status of [401, 403, 429, 500]) {
    await assert.rejects(generateOpenAiDraft('askMimo', { request: 'test' }, {
      apiKey: 'private-key', fetcher: async () => Response.json({ secret: 'private-key', input: 'sensitive' }, { status }),
    }), error => error instanceof Error && !/private-key|sensitive/.test(error.message));
  }
});

test('refused, truncated and invalid drafts cannot reach a form', async () => {
  for (const response of [result({ draft: 'partial' }, 'incomplete'), result({ unexpected: true }),
    Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No' }] }] })]) {
    await assert.rejects(generateOpenAiDraft('askMimo', { request: 'test' }, { apiKey: 'test', fetcher: async () => response }));
  }
});

function request(body: unknown, authorization = 'Bearer test-session') {
  return new Request('https://sheiqpro.com/api/ai/draft', { method: 'POST', headers: { authorization, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
test('endpoint rejects anonymous, invalid and oversized requests before generation', async () => {
  const generate = async () => { assert.fail('generation must not run'); };
  assert.equal((await handleOpenAiDraft(request({ task: 'askMimo', input: {} }, ''), generate)).status, 401);
  for (const body of [{ task: '__proto__', input: {} }, { task: 'unknown', input: {} }, { task: 'askMimo' }, { task: 'askMimo', input: 'x'.repeat(17000) }]) {
    assert.equal((await handleOpenAiDraft(request(body), generate)).status, 400);
  }
});
test('endpoint forwards the exact authenticated session and returns uncached drafts', async () => {
  const response = await handleOpenAiDraft(request({ task: 'askMimo', input: { request: 'TEST ONLY' } }), async (token, task, input) => {
    assert.equal(token, 'test-session'); assert.equal(task, 'askMimo'); assert.deepEqual(input, { request: 'TEST ONLY' });
    return { draft: 'A draft' };
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { draft: { draft: 'A draft' } });
});
test('failed access or quota checks cannot leak private errors', async () => {
  const response = await handleOpenAiDraft(request({ task: 'askMimo', input: {} }), async () => { throw new Error('private database credential'); });
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /private database credential/);
});
test('known provider failures return fixed actionable messages without raw provider data', async () => {
  const response = await handleOpenAiDraft(request({ task: 'askMimo', input: {} }), async () => { throw new AiDraftError('provider_request', 400); });
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.equal(body.code, 'provider_request');
  assert.match(body.error, /model configuration/);
  assert.equal(Object.hasOwn(body, 'providerStatus'), false);
});
