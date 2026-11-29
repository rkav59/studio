# External assistants through MCP

SHEiQpro no longer calls a hosted AI model. External assistants generate drafts using their own service. The app offers a reviewable prompt and accepts a JSON response validated against the task's schema. The existing review dialog runs before a draft is returned to a form. No draft is automatically persisted.

## Connection

- Production MCP resource: `https://sheiqpro.com/mcp`
- Connection screen: `/settings/ai-connections`
- OAuth consent screen: `/oauth/consent`
- Public discovery: `/.well-known/oauth-protected-resource/mcp`
- Authorization server: the existing Supabase project, `/auth/v1`

The server supports stateless Streamable HTTP with JSON responses, `initialize`, `ping`, `tools/list`, `tools/call`, `prompts/list`, and `prompts/get`. It advertises `search`, `fetch`, and `prepare_draft` tools, plus eleven drafting prompts. The AI model runs in the connected assistant. There are no write tools.

## Production activation

Deploy the app routes before enabling the OAuth server. Do not enable the OAuth server without the access-token hook: the MCP endpoint deliberately rejects ordinary app tokens.

1. In Supabase Authentication → Hooks, select `public.mcp_access_token_hook` as the custom access-token hook. If a hook is already configured, incorporate this logic into that hook rather than replacing it blindly.
2. In Authentication → OAuth Server, configure authorization path `/oauth/consent`. Keep the existing production Site URL, `https://sheiqpro.com`.
3. Enable the OAuth server and dynamic client registration for remote assistants. Users must approve each connection.
4. Test a real assistant connection: discovery, PKCE authorization, consent, token exchange, tools, record search, record retrieval and disconnect. Confirm denial and expired-request paths too.
5. Confirm the token has audience `https://sheiqpro.com/mcp`, role `sheiq_mcp_reader`, and a client ID. Never paste tokens into logs, documentation or source.

These production settings have not been enabled by the code migration. `/api/mcp/status` reports authorization-server discovery availability, not a completed end-to-end connection.

## Access boundaries

Migrations create a separate non-inheriting database role. It has no membership in `authenticated`, no table writes, no storage or billing access, and no access to existing write RPCs. Its policies limit reads to the active user's own records in their current organization and an operational collection allowlist. Clinical records are excluded. The HTTP record response omits attachments, evidence and common contact/credential fields; free-text incident descriptions can still contain personal information, disclosed in consent.

`mcp_session_active()` checks that the issuing session and unrevoked OAuth consent still exist. The record/profile policies and HTTP authentication require this check, so revocation denies further reads immediately. Already retrieved copies are controlled by the external assistant.

The hook changes only OAuth-issued tokens. Native sign-in claims are preserved. It uses server-owned claims, never editable user metadata, to identify an OAuth token. The endpoint validates the token with Supabase, then checks user binding, issuer, audience, role, active consent/session and current membership.

## Draft workflows

Hazards, risk assessment, root cause, safety recommendations, drill scenarios, KPI review, legal research, management reports, audit analysis, contractor evidence review and general SHE materials use the external handoff. The user copies a reviewed prompt, requests a draft from their assistant, then imports its JSON response and reviews it before applying it. Legal claims need primary-source verification and contractor approval remains a human decision.

The former Gemini server actions fail closed for old browser bundles. Gemini/Genkit dependencies and developer scripts are removed. Document text extraction and email reminders remain ordinary application features.

## Verification

Tests cover protocol authentication and origins, invalid and oversized arguments, unavailable write tools, all draft output contracts, safe consent return URLs, owner/tenant isolation, clinical exclusion, restricted table/RPC privileges, inactive users, revoked connections, and native-token preservation. Test fixtures include the Supabase OAuth roles and auth tables needed for migration replay.

References:
- https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- https://supabase.com/docs/guides/auth/oauth-server/token-security
- https://modelcontextprotocol.io/specification/2025-06-18/basic/transports
