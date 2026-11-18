# Offline incident capture (first release)

The incident, near miss and hazard event form can save a new report in this browser's IndexedDB before attempting Supabase delivery. The workspace banner shows the signed-in user's pending report count, retries automatically when connectivity returns, and offers a manual retry button. The server remains authoritative: a locally saved report is not shown as a completed server record until its create succeeds.

Each queued report has a stable UUID. Retries use a create-only RPC. If the create succeeded but its response was lost, a matching owned server record resolves the retry without overwriting server edits. Server permission errors remain visible as pending and need attention. The queue is scoped to the signed-in user and organisation and is never synchronised under a different account.

**Current limits:** Open the form while the app is available; a fresh offline page load and offline sign-in are not supported yet. Other modules, attachments, AI features and server-backed lists still require connectivity. Browser private mode, storage clearing, device loss or a full browser storage quota can discard unsynced reports. Keep the browser data and sync before switching devices. Organisation administrators should treat the local device as holding sensitive SHE records.

Next slices: cached read-only reference data and authenticated app shell, then offline capture for inspections and audits, then attachment staging and conflict review. Each module needs an explicit sync state and tested permissions before release.
