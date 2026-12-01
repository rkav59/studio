# OpenAI API setup

Mimo, document field extraction and drafting tools use the server-only `/api/ai/draft` endpoint. Supabase authenticates each request; active membership, permitted roles, subscription access and the existing atomic AI request allowance are checked before contacting OpenAI. Developer organisation members keep their billing exemption. External assistant endpoints and connector screens have been removed. Apply the retirement migration to deny delegated OAuth issuance and retire the reader role without deleting records.

## Configuration

1. Use the SHEiQpro OpenAI project. Create a dedicated key restricted to Responses write access. Never commit the key or expose it with a `NEXT_PUBLIC_` variable.
2. Add API credits in the OpenAI account. ChatGPT subscription billing is separate. Configure provider-side usage alerts and any available enforced limits.
3. Set `OPENAI_API_KEY` as a sensitive Vercel environment variable. Set `OPENAI_MODEL=gpt-6-luna` and `OPENAI_API_ENABLED=true` for the intended environments, then redeploy.
4. Apply `supabase/migrations/20261130170000_openai_usage_controls.sql` once (do not separately apply the older `docs/ai-usage-controls.sql`). Enable `ai_private.limits` only after validating model access and the intended request allowance. Its one-cent reservation is an application request counter, not actual provider cost accounting or a guaranteed dollar cap. Drafting requests are limited to 12 KB of input and 4,000 output tokens. Field extraction accepts up to 192 KB of text or an inline PDF up to 3 MB; keep provider-side controls independent.
5. Test Mimo and hazard identification using synthetic data. Verify missing credentials, denied membership, unsupported plans, disabled usage controls and exhausted allowances fail before any paid request.

Responses use `store:false`, a 55-second provider timeout, strict JSON schema output and Zod validation. Refusals, incomplete responses and malformed output are rejected. The server does not log prompts, keys or provider response bodies. `store:false` disables response storage; it does not promise zero provider retention.

Generation has no record-retrieval, browsing or record-write tools. Legal-register output requires current primary-source verification. Drafts entering forms retain the human review step; Mimo displays advisory answers without saving business records.

`/api/ai/status` reports configuration presence only. It does not certify API credits, model permissions or database readiness. Live generation acceptance remains required after provisioning.
