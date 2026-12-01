import { reportServerError } from '@/lib/monitoring/report-server-error';
import { isDraftTask, type DraftTask } from './draft-tasks';
import { validateTaskInput, MAX_AI_REQUEST_BYTES } from './document-input';
import { AiDraftError } from './draft-error';

type Generate = (token: string, task: DraftTask, input: unknown) => Promise<unknown>;
const headers = { 'Cache-Control': 'private, no-store' };
export async function handleOpenAiDraft(request: Request, generate: Generate): Promise<Response> {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return Response.json({ error: 'Sign in to use AI.' }, { status: 401, headers });
  if (!request.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'JSON is required.' }, { status: 415, headers });
  let body;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error('No request');
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_AI_REQUEST_BYTES) { await reader.cancel(); throw new Error('Request too large'); }
      chunks.push(value);
    }
    body = JSON.parse(await new Blob(chunks).text());
    if (!isDraftTask(body?.task)) throw new Error('Unknown task');
    validateTaskInput(body.task, body.input);
  } catch { return Response.json({ error: 'Choose a supported AI task and provide a summary of up to 12 KB.' }, { status: 400, headers }); }
  try { return Response.json({ draft: await generate(token, body.task, body.input) }, { headers }); }
  catch (error) {
    await reportServerError(error,'ai_draft',error instanceof AiDraftError?'provider_failure':'unexpected_failure');
    if (error instanceof AiDraftError) {
      console.warn('openai_draft_failed', { task: body.task, code: error.code, providerStatus: error.providerStatus });
      return Response.json({ error: error.message, code: error.code }, { status: 502, headers });
    }
    // Auth, database and network exceptions may contain private details; keep them server-side.
    return Response.json({ error: 'AI could not complete this request. Check your session, AI access and API setup, then retry.' }, { status: 503, headers });
  }
}

