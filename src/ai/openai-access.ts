import 'server-only';
import { verifiedClient } from '@/lib/supabase/server';
import { billingDb, isEntitled } from '@/lib/billing/server';
import { BILLING_ENABLED } from '@/lib/billing/feature-flags';
import { isDeveloperOrganizationMember } from '@/lib/billing/developer-organization';
import { generateOpenAiDraft } from './openai-provider';
import type { DraftTask } from './draft-tasks';
import { retrieveWorkspaceContext } from '@/lib/mimo/knowledge';
import { syncOperationalRecords } from '@/lib/mimo/record-sync';

export async function authorizeOpenAiRequest(token: string, reserve = true) {
  const { client, user } = await verifiedClient(token);
  if (user.is_anonymous || !user.email_confirmed_at) throw new Error('Verify your email before using AI.');
  const { data: profile, error } = await client.from('profiles')
    .select('organization_id,active,role,country').eq('id', user.id).single();
  if (error || !profile?.active || !profile.organization_id || !['admin', 'she_officer', 'authorizer', 'she_rep'].includes(profile.role)) {
    throw new Error('An active organisation membership with AI access is required.');
  }
  // OAuth connector sessions have their own explicit read/draft scope; they cannot spend API credits.
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  if (claims.client_id) throw new Error('Sign in directly to SHEiQpro to use OpenAI.');
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey?.trim() || process.env.OPENAI_API_ENABLED !== 'true') throw new Error('OpenAI setup is pending. Ask your administrator to complete API configuration.');
  const admin = billingDb();
  if (BILLING_ENABLED && !isDeveloperOrganizationMember(profile, Boolean(user.email_confirmed_at))) {
    const { data: subscription, error: subscriptionError } = await admin.from('organization_subscriptions')
      .select('plan_id,status,current_period_end').eq('organization_id', profile.organization_id).maybeSingle();
    if (subscriptionError) throw new Error('Subscription access could not be verified.');
    if (!isEntitled(subscription)) throw new Error('An active SHEiQpro subscription is required to use AI.');
    if (subscription?.plan_id === 'individual_starter') throw new Error('AI is available on Professional and Business plans.');
  }
  if (reserve) await reserveOpenAiUsage(user.id, profile.organization_id);
  return {client,user,profile,apiKey,model:process.env.OPENAI_MODEL};
}
export async function reserveOpenAiUsage(member: string, tenant: string) {
  const admin=billingDb();
  const { data: reservation, error: quotaError } = await admin.rpc('reserve_ai_request', {
    member_id: member, tenant_id: tenant,
  });
  if (quotaError || reservation === 'disabled') throw new Error('AI usage controls are not enabled. Ask your administrator to complete setup.');
  if (reservation !== 'allowed') throw new Error(reservation === 'daily_limit'
    ? 'Your daily AI allowance has been reached. Try again tomorrow (UTC).'
    : 'The AI request allowance has been reached. Contact your administrator.');
}
export async function runOpenAiDraft(token: string, task: DraftTask, input: unknown) {
  const {client,user,profile,apiKey}=await authorizeOpenAiRequest(token);
  if (task === 'generateSafetyRecommendation' && input && typeof input === 'object' && !Array.isArray(input)) {
    input = { ...input, country: profile.country?.trim() || 'Not specified; use general guidance without assuming a jurisdiction.' };
  }
  // Failed requests remain reserved because the provider may have processed them.
  const usesWorkspace = !['extractDocumentField','convertDocument','generateSheInductionGuide'].includes(task);
  if(usesWorkspace) await syncOperationalRecords(profile.organization_id).catch(()=>{});
  const retrieval = usesWorkspace
    ? await retrieveWorkspaceContext(client, profile.organization_id, user.id, profile.role, JSON.stringify(input).slice(0, 2000))
    : { context: '', sources: [], state: 'disabled' };
  const draft = await generateOpenAiDraft(task, input, { apiKey, model: process.env.OPENAI_MODEL, libraryContext: retrieval.context });
  if (task === 'askMimo') return { ...draft, librarySources: retrieval.sources, retrievalState: retrieval.state };
  if (task === 'generateSafetyRecommendation' && 'recommendations' in draft && retrieval.sources.length) {
    return { ...draft, recommendations: draft.recommendations + '\n\n## Workspace sources supplied for analysis\n' +
      retrieval.sources.map(source => '- [' + source.reference + ': ' + source.title.replace(/[\[\]\r\n]/g, ' ') + '](' + source.href + ')').join('\n') };
  }
  return draft;
}

