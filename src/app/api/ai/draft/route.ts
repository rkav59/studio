import { handleOpenAiDraft } from '@/ai/openai-handler';
import { runOpenAiDraft } from '@/ai/openai-access';
export const runtime = 'nodejs';
export const maxDuration = 120;
export const POST = (request: Request) => handleOpenAiDraft(request, runOpenAiDraft);
