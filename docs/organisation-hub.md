# Organisation hub

The authenticated app shell reserves a 320px right column at widths of 1440px and above. Below that width, the Organisation hub button opens a right-side drawer with keyboard focus handling, Escape dismissal and a reachable close button. The hub scrolls independently on short screens.

The panel reads the current organisation name and ID, the user's role, authorised SHE programmes and upcoming meetings, and a member directory. Existing business record ownership and RLS remain unchanged: the agenda shows only records the signed-in user may read.

## Release prerequisites

Apply `supabase/migrations/20261117114601_workspace_presence.sql` through the normal reviewed migration process before enabling the release. No Google Cloud services or active cloud billing account are required. This change does not apply migrations or modify production configuration automatically.

Presence uses an authenticated heartbeat every 30 seconds while a tab is visible and connected. Members are considered online for 90 seconds after their latest heartbeat. Normal disconnects remove that tab's session; abrupt disconnects expire within 90 seconds. Multiple tabs use independent session IDs. Only names, roles and status are returned by the tenant-scoped directory RPC. When the RPC or heartbeat fails, status is shown as unavailable/unknown rather than falsely offline. No service-role key is used in the browser.

## Verification

`npm run typecheck`, targeted ESLint, and `node --import tsx --test tests/workspace-presence.test.ts`. The database test exercises tenant boundaries, anonymous denial, inactive membership, heartbeat expiry, direct-table denial and multiple simultaneous sessions. Authenticated production routes and deployed RPC integration require release validation after migration.
