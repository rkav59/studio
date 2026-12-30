# UI and UX audit acceptance record

Audit source: SHEiQpro Web UI and UX Audit(1).md, 27 November 2026.
Implementation branch: ux/audit-remediation. Review: https://github.com/rkav59/studio/pull/70.

**Release status: acceptance incomplete.** This document records implementation and verification separately. A passing build does not establish that the authenticated usability session passed.

Current UI work follows the [SHEiQpro Human Interface Guidelines](interface-standards.md). The findings below record the earlier audit.

## Findings

| ID | Implemented change | Automated evidence | Remaining acceptance evidence |
|---|---|---|---|
| 01 | Management reports use selected, authorised source records. Source counts, record IDs, scope, cutoff and dates accompany preview, PDF, text and email. Sample reports are labelled in every export and each PDF page. | Empty and three-record period regression. | Download all formats with three synthetic incidents and reconcile them to the preview. |
| 02 | Global search carries the record ID into a detail URL; assets use their existing detail view. Risk assessment actions open the form. The selected query is retained by user and workspace. | Exact incident, hazard and asset destination tests. | Enter/touch selection and Back with similar results. |
| 03 | Incident and hazard registers enable only their own query; assessment/register errors no longer replace the page. Each list retains its creation action and retry. | Type checking; existing database/read regressions. | Inject assessment failure and verify the incident list remains usable. |
| 04 | First setup has an enabled “Use these settings and continue” action with unchanged defaults. Saving explicitly completes setup and routes to the landing page. | Rendered component test; setup routing tests. | First sign-in and second sign-in as a new individual subscriber. |
| 05 | Initial reporting defers classification. Officers review through a scoped, attributed workflow with reporting basis, conflict protection and review history. | PostgreSQL role, cross-organisation, ownership and review-history tests; KPI regression. | Reporter-to-officer flow and resulting personal KPI/source reconciliation. |
| 06 | Online saves open the exact record; offline saves show an immediate receipt without downloading a new route. Pending report IDs, site, save time and sync state remain in the banner. | Two-report offline/retry regression; existing outbox isolation/idempotence tests. | Browser offline/reconnect, two same-site reports and exact final row counts. |
| 07 | Dashboard cutoff advances after successful query updates. It shows scope, exact range and as-of time; open work is labelled all-time. | Type checking and period-filter tests. | Leave dashboard open and create a report in another tab; reconcile after automatic refresh. |
| 08 | Trial/subscribe actions wait for confirmed eligibility, unknown eligibility has retry, and Business shows the two-seat minimum for each term. | Delayed/error/prior-trial/active action tests. | Delayed and failed responses in the browser and active subscription portal. |
| 09 | Crane records store units with both measurements, expose N/A counts/reasons and equipment-class checklist requirements, and distinguish evidence from operating authorisation. Legacy units remain “not recorded”. | N/A, mandatory-check and defect outcome tests. | Enter/export kg and metric-tonne inspections, all-N/A history and mandatory profile changes. |
| 10 | Preferred KPI appears before work queues and events. Source and review links lead to the incident register; unresolved reports have a direct filter. | Type checking and source filtering. | Supervisor review at 390 CSS pixels, before scrolling through events. |
| 11 | Quick Access means personal pins. Page pinning is available in the shell; the risk hub has a compact section menu. Retired hub settings are removed. | Setup component test confirms retired hub controls are absent; preference validation tests. | Pin/unpin a page and verify the sidebar. |
| 12 | Hazard actions have contextual names, creation uses blue, Mimo has a visible focus ring, and touched typography uses shared Geist roles. Dashboard surfaces follow theme tokens. | Existing accessible-search tests; type checking. | Keyboard/screen-reader, contrast, dark mode, 200% zoom, 320-pixel reflow and short-height dialogs. |
| 13 | Opening the centre does not mark notices read. Opening one notice marks that one; Mark all is explicit. Reminders have a separate count and exact event destination. | One-of-three notice test; account-scoped read-state tests. | Open one of three notices, close and confirm two remain unread; open a reminder. |
| 14 | Mimo stays mounted when its drawer closes, is keyed by user/workspace, and confirms clearing a conversation. Responses remain reviewable drafts. | Type checking and source review. | Draft, close, navigate, reopen; then sign out and use a different account. |
| 15 | Profile loading/error/missing states retain Retry and Sign out, including the protected shell. Forgot password opens recovery with optional email prefill. | Type checking; authentication regressions. | Failed profile request, reachable sign-out, and empty-form recovery. |
| 16 | Laboratory viewers see findings without editable entry fields; officers open Record finding and completed feedback resets on the next entry. | Actual read-only component rendering regression. | Officer save/next-entry feedback and finding verification. |

## Data and scope decisions

- Legacy incidents are not backfilled as confirmed non-recordable. Missing classification status is displayed as **Legacy classification — review required**. Previously recorded positive classifications remain in historical KPIs, accompanied by the pending-review count.
- New reports carry **Awaiting classification** and are excluded from confirmed recordable counts until reviewed.
- Dashboard figures remain **My records**. Management reports offer My records, or an officer-only scope of workspace incidents plus that officer's other authorised records. That mixed scope is stated explicitly; other business-record RLS is unchanged.
- Classification review adds narrow incident-only read/update functions. Active officer/admin membership and organisation matching are checked in the database. The generic API cannot mark a reporter's record reviewed.
- Notice read state remains local to this device, organisation and account. Upcoming reminders do not contribute to the unread badge.
- Retired hub preferences remain readable for compatibility but have no settings controls.

## Execution log

- Baseline production source: 862a8c887a7ef8f41d9bb3402b40237c88bc35f3.
- Existing 90-test baseline passed after the initial changes.
- Focused audit/component/notification run: 13 passed, zero failures.
- New PostgreSQL acceptance test passed: an officer reviews a representative's incident, other organisations cannot access it, ownership is preserved, and stale review writes are rejected.
- Full local suite: 100 passed, zero failures; TypeScript passed. The updated database suite also passed all 15 tests after the classification guard was added.
- Hosted migration 20261128191929_incident_classification_review applied successfully. Anonymous execution is denied, the classification trigger is present, and unauthenticated officer review is rejected.
- Security advisors report the two intentional authenticated review functions as SECURITY DEFINER endpoints. Both enforce active membership, officer/admin role and organisation scope. Anonymous execution is revoked. Review guidance: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- Final CI and preview deployment results are recorded on the PR.
- Authenticated browser session on the PR preview, 29 November: signed in as a test user and confirmed dashboard, incident register, record detail, and billing render. The first preview failed billing verification because its server-side Supabase key was production-only; the user authorised preview scope, the environment was updated, and redeployment `dpl_Ah234K9swJy9hyGj3f8KmGsvXfjF` reached READY. The rebuilt preview loaded the dashboard.
- Browser reflow: dashboard and billing had no horizontal overflow at 320, 360, 390, 768, 1024, and 1440 CSS pixels, including 320 × 400. This does not establish the separate 200% browser-zoom or dialog checks.
- In a personal test workspace at 390 pixels, Recordable incidents preceded other KPIs, action queue, and events. The scope and as-of date were visible; after a synthetic near miss, the dashboard counted one near-miss report. Quick Access displayed Dashboard after pinning. Mimo retained an unsent draft on close/reopen on the same page. Search for the synthetic site's name returned the saved incident and opened its exact ID route.
- A synthetic near miss (ID `0aee96aa-4250-4212-88f2-f2bfe280230e`) first showed a local receipt despite an online browser. Retry sync saved it to the server and opened that exact record. The officer review saved a non-recordable decision with an explicit synthetic reporting basis; the register showed Reviewed. Investigate why the initial online submit queued locally before claiming the direct-online save criterion passes.
- The incident detail initially printed classification review history as raw JSON. A readable history section was committed in `e6d76715e5f2c13bf7305ebc0ccd9d366ca73391`.
- Exact-head `3c3ac0afb3c8851109bb33f6c3cb037604537cb6` passed both GitHub workflows and reached Vercel READY. The review history rendered as a readable classification, decision, timestamp and reporting basis in the signed-in browser. A second synthetic near miss (ID `4554c24f-ef60-4e73-95fc-1c93d0d73e30`) synced on its first online submission and opened the exact detail route. The dashboard then showed two near misses and one report awaiting review, consistent with the first report's reviewed state.
- There were no published notices or reminders in the test account, so the one-of-three read-state flow could not be observed. The other synthetic-record, permission, export, offline/reconnect, first-sign-in, dark-mode, zoom, and dialog scenarios remain open.
- In Laboratory Safety the officer opened Record finding, saved a synthetic labelled test finding in QA TEST LAB, and saw it in My laboratory findings with a Verify and close action. The Save button showed Done, then reset to its normal label when starting another entry. A read-only role was not available in this session, so viewer visibility remains unverified.
- Crane and Hoist Safety rendered class-specific mandatory checks, an unassessed/N/A count, an N/A reason field, reviewer checklist configuration, and an explicit load-unit choice. Changing the load unit to metric tonnes worked. An inspection/export with representative kg and tonne measurements remains unverified; no fabricated lifting approval was recorded.
- The rebuilt preview billing page confirmed the test account's Professional monthly trial, first payment date, and Manage subscription control. The earlier unknown-eligibility state showed Retry rather than offering checkout. The delayed-response, prior-trial, portal-return, and payment flows were not exercised.
- Management report preview reconciled two synthetic incident IDs and one laboratory finding ID for the selected month. Both text and PDF download actions produced named files at a 320 × 400 dialog viewport without horizontal page overflow; the downloaded file contents were not independently opened. The initial preview exposed an incident-classification label on a laboratory finding and a workspace filter on non-incident records despite the “my other records” label; both source-label and scope-query corrections were made.
- The report corrections reached a READY preview. The laboratory finding now reads **Recorded**, while incident rows retain their actual review states. My records and Workspace incidents and my other records each listed the two test incident IDs and the one personal hazard ID, with the mixed scope stated in the heading. A separate organisation member's incident is still needed to verify the broader workspace incident scope and personal-only non-incident scope across accounts. Keyboard ArrowDown and Enter on global search opened the exact selected incident detail route.
- The user attached the earlier 805-byte text export (`SHEiQpro-management-report.txt`). Reading its 14 lines confirmed the period, as-of timestamp, counts of 2 incident reports and 1 hazard report, and all three exact synthetic source IDs and their then-current review states. As expected for an export made before the label correction, it calls the laboratory finding “Legacy classification - review required”; the rebuilt preview displays **Recorded**. The PDF has not been attached and its bytes remain unverified.
- Required viewports: 320, 360, 390, 768, 1024 and 1440 CSS pixels, plus a short-height dialog and 200% zoom.
- Use synthetic records and a test workspace. Do not record incident descriptions or health details in analytics.

## Release gate

Keep the PR in draft until the remaining acceptance evidence above is captured and any failures are corrected. The additive review migration is already applied for hosted acceptance testing. Confirm the exact merged production commit is READY in Vercel before calling the work deployed.

