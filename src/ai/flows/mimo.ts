'use server';

import { ai } from '@/ai/genkit';
import { runGuardedAi } from '@/ai/guard';
import { MAX_AI_OUTPUT_TOKENS } from '@/ai/model-config';

export async function askMimo(input: { request: string }, token: string) {
  if (typeof input?.request !== 'string' || !input.request.trim() || input.request.length > 5000) {
    throw new Error('Enter a task of up to 5,000 characters.');
  }
  return runGuardedAi(token, input, async () => {
    const result = await ai.generate({
      system: 'You are Mimo, the SHEiQpro assistant. Help draft practical safety, health and environmental checklists, schedules, templates and guidance. Ask for missing context when needed. You cannot access records or execute changes. Never claim to have scheduled work, approved decisions or verified compliance.',
      prompt: input.request,
      config: { maxOutputTokens: MAX_AI_OUTPUT_TOKENS }
    });
    if (!result.text.trim()) throw new Error('Please try again.');
    return { draft: result.text };
  });
}
