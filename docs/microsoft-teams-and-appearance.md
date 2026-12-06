# Microsoft Teams meetings and dark theme

Settings includes an immediate Dark theme switch and Use device theme. The choice is stored by next-themes on the current device. MUI and Tailwind surfaces share the selected mode. No workspace preference save is required.

## Teams operation

Hosts can paste an existing HTTPS Teams link when scheduling. Current invitees can launch it from the saved meeting. Calls use Teams/the Teams web app, rather than an embedded iframe.

With account linking configured, hosts connect a Microsoft work/school account in Settings or Online meetings, then select Create Teams meeting on a saved schedule. Create-or-get uses a stable external ID, so retrying does not create duplicate rooms. The organizer controls lobby admission. Schedule changes require Sync Microsoft Teams; the app withholds a stale managed link until synchronization finishes. After cancelling the local schedule, use Remove cancelled Teams room to invalidate its Teams link. A pasted link is managed in Teams; replacing, removing or cancelling its local schedule does not cancel that external call.

In-app invitees are not Microsoft calendar/email invitations. This integration does not send email, manage Outlook calendar events, track attendance or record calls. App invite removal hides the schedule and link immediately; a previously copied Teams URL remains subject to Teams lobby/admission controls.

## Microsoft application setup

1. Register a Web application in Microsoft Entra for organizational accounts (single-tenant or organizational multitenant as appropriate). Personal Microsoft accounts cannot use the Graph online-meetings API.
2. Register this exact Web redirect URI: `https://sheiqpro.com/api/integrations/microsoft-teams/callback`. Preview/local environments need their own exact redirect URI and matching NEXT_PUBLIC_APP_URL.
3. Add delegated Microsoft Graph permissions `User.Read` and `OnlineMeetings.ReadWrite`, with `offline_access`. Complete tenant admin consent if required by the tenant's consent policy. Organizers need a Teams-enabled work/school account and applicable license.
4. Store server-only Vercel environment variables:
   - MICROSOFT_TEAMS_CLIENT_ID: application/client ID.
   - MICROSOFT_TEAMS_CLIENT_SECRET: application secret (never a NEXT_PUBLIC variable).
   - MICROSOFT_TEAMS_ENCRYPTION_KEY: a random 32-byte key encoded as base64, retained for decrypting stored refresh tokens.
   - NEXT_PUBLIC_APP_URL: the deployment's canonical origin.
5. Apply the online-meeting scheduling migration followed by the Teams migration, then deploy the reviewed source.
6. In Settings, connect the organizer's Microsoft account and grant consent. The setup is not live until this step succeeds.

OAuth uses PKCE, a browser-bound HttpOnly SameSite cookie and a one-time database state with a 10-minute expiry. Refresh tokens and PKCE verifiers are encrypted with AES-256-GCM and stored in RLS-enabled service-role-only tables. Microsoft access tokens are used only on the server. Disconnect removes the stored credential; it does not revoke Microsoft consent or delete existing rooms. Revoke consent in Microsoft account/tenant settings when needed.

## Validation

Run TypeScript, build and the repository test suite. Database regression tests cover invitation access, host-only writes, URL validation and browser-role denial of provider credentials. Authenticated/live Microsoft consent and call checks require a configured app and organizer account.
