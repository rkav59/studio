# Online meeting scheduling preview

Open **SHE Meetings & Programs → Online meetings**. Hosts can schedule, reschedule and cancel, and add or remove active workspace invitees. The in-app list and direct links are invite-only, including for other admins in the same workspace. Invites are in-app only. Existing SHE meeting and programme records are unchanged. Microsoft Teams links and host account linking are described in [Microsoft Teams meetings and dark theme](microsoft-teams-and-appearance.md). External guests, alerts and attendance tracking are not part of this scheduling feature.

## Verify without touching production

1. Point a development/preview deployment at an **isolated** Supabase environment, not the live project. Apply the repository migrations there, including `20261205095000_online_meeting_schedules.sql`.
2. With a permitted role, schedule a meeting with a second account in the workspace; open the exact schedule using both accounts. Verify that an uninvited third account and an account in another workspace cannot open it.
3. Remove the invitee, reschedule, and verify that reopening as the removed invitee no longer shows the details. Invite a new member and cancel the meeting; the new invitee should see Cancelled.
4. Check the form, list and details at 320, 360, 390, 768, 1024 and 1440 CSS pixels. Verify the action buttons and keyboard focus order, and that meeting times are displayed in each device's local zone.
5. The repository database tests exercise the migration and access policy with local test data. Run `npm test` alongside typecheck and build.

Do not apply the migration to the live database for this preview. No video provider account or keys are required.
