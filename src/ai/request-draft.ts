'use client';
import { z } from 'zod';
import { getSupabase } from '@/lib/supabase/client';
import { parseAiDraft, type DraftTask } from './draft-tasks';
import { validateTaskInput } from './document-input';

export async function requestAiDraft(task: DraftTask, input: unknown, options: { signal?: AbortSignal } = {}): Promise<unknown> {
  validateTaskInput(task, input);
  const { data: { session } } = await getSupabase().auth.getSession();
  if (!session) throw new Error('Sign in to use AI.');
  const response = await fetch('/api/ai/draft', {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, input }),
    signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(65000)]) : AbortSignal.timeout(65000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not generate a draft. Retry.');
  const draft = parseAiDraft(task, JSON.stringify(result.draft));
  if (task !== 'askMimo') return draft;
  const source = z.object({ id: z.string().uuid(), title: z.string().max(255),
    href: z.string(), reference: z.string().regex(/^Library [1-4]$/) })
    .refine(value => value.href === '/library?document=' + encodeURIComponent(value.id));
  const retrieval = z.object({ librarySources: z.array(source).max(4),
    retrievalState: z.enum(['disabled','ready','empty','unavailable']) }).safeParse(result.draft);
  return retrieval.success ? { ...draft, ...retrieval.data } : draft;
}
