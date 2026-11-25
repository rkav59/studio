# Workspace settings

Settings is available to every active organisation member from the sidebar. Personal choices are saved per user and organisation in `user_preferences` and follow the account across devices. Defaults preserve the existing dashboard and pinned organisation hub.

- Workspace: a validated landing page, up to six favourite pages, selected/reordered dashboard metric cards and optional dashboard sections. Explicit Dashboard links still open the dashboard; root, email sign-in and Google sign-in use the selected landing page. Invitation redirects retain their existing priority.
- Organisation hub: pin or unpin the desktop column, choose a 280/320/360px width, show or hide My workspace and organisation users. The action queue and programmes now live on the dashboard. The column can also be collapsed for the current session. Small screens use a drawer bounded to the viewport.
- Notifications: an in-app event-reminder centre with category and date-window preferences. Quiet hours mute its badge using device-local time; the centre can still be opened manually. Only meetings/programmes the user can already read are queried. There is no email, push or SMS delivery in this release.
- Accessibility: larger body/control text, compact dashboard card/table spacing, and reduced motion. OS reduced-motion preferences remain respected; chart animation also honours the saved option. Interactive controls retain 44px targets.
- Organisation branding: administrators can edit the organisation name, tagline and raster logo shown in the hub. Uploads accept PNG/JPEG/WebP up to 200 KB, validate decoding/dimensions locally and retain the previous logo on failure. Logos are stored as bounded data URIs in the organisation row; no external image URLs or SVG are accepted.

The settings forms have explicit Save actions, retain drafts after failures and require a successful initial load before changing personal choices. Restore defaults stages changes for review before saving.

## Database and verification

`20261117152602_workspace_settings.sql` adds the private preference table and organisation branding columns. RLS binds preferences to `auth.uid()` and the current active membership. Branding updates require a server-owned administrator profile; column grants prevent changing organisation identity. The migration is applied to the connected SHEiQpro project and uses the exact version in its migration ledger.

Model tests cover safe landing routes, unique/bounded choices, overnight quiet-hour boundaries, event filtering and image formats. PostgreSQL tests cover preference isolation (including from administrators), same-organisation membership, inactive/anonymous denial, admin-only branding, cross-tenant updates and immutable identity fields. The release must also pass CI TypeScript/build checks and authenticated responsive browser checks before merge.
