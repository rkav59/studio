'use client';
import { getSupabase } from '@/lib/supabase/client';
import { parseExternalDraft, type ExternalTask } from './external-tasks';
import { validateAiInput } from './input-policy';

export async function requestAiDraft(task: ExternalTask, input: unknown): Promise<unknown> {
  validateAiInput(input);
  const { data: { session } } = await getSupabase().auth.getSession();
  if (!session) throw new Error('Sign in to use AI.');
  const response = await fetch('/api/ai/draft', {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, input }),
    signal: AbortSignal.timeout(65000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not generate a draft. Retry.');
  return parseExternalDraft(task, JSON.stringify(result.draft));
}
