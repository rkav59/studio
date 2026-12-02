# Audit CAPA
Open SHEQ Audits → CAPA register. Create a CAPA from a saved non-conformance, or select Create or open CAPA beside an existing audit action. Creation is idempotent for each audit/finding pair. The original finding is retained as an immutable snapshot; legacy audit status is not silently changed.

## Workflow
1. Identify containment/correction, root cause and analysis method.
2. Assign an active lead and qualified effectiveness reviewer; define effectiveness criteria and review date.
3. Add corrective and preventive actions with specific deliverables, owners and due dates.
4. Action owners or the lead record implementation notes and mark actions implemented.
5. Attach objective evidence. Request verification after all actions are implemented.
6. The assigned independent reviewer evaluates effectiveness and closes or returns the CAPA for further action. Closure cannot precede the planned review date.
7. Managers can cancel active CAPAs with a reason. Managers or reviewers can reopen closed/cancelled CAPAs with a reason. Leads may withdraw a verification request to revise the plan.

Review independence excludes the creator, lead, action assignees and anyone who planned or implemented the CAPA. A sole-member administrator may self-review only with an explicit justification, retained in history.

## Access and integrity
CAPAs are readable by active same-organisation managers and CAPA participants. Visitors and other tenants are excluded. Creating a CAPA requires access to the source audit as its owner and an admin, SHE officer or SHE representative role. Leads/managers edit plans; owners implement assigned actions; qualified assigned reviewers verify effectiveness. Direct table writes are revoked. All commands use row locks and expected versions, with transactional subscription enforcement on child mutations.

Uploads are private, restricted to PDF/JPEG/PNG/WebP/text up to 10 MB and registered against the CAPA. Registered files and decision history cannot be removed through the feature. Authorised expiry-of-retention purges clean up CAPA children and private uploads before removing their parent. Signed download URLs expire after 60 seconds. Orphan uploads can be cleaned up by the uploader. Source records are not overwritten.

## Reminders, search and reports
Outstanding assigned actions and reviews appear in workspace action queues and deep-link to the CAPA. The register supports search, status/severity/overdue/ownership filters, action progress and filtered CSV export. Global search recognises CAPA titles and CAPA-number references. Reports include plan, action implementation, evidence metadata and decision history; download Markdown or print/save PDF. This release does not send CAPA emails.

## Validation
Database tests cover tenant isolation, roles, reviewer independence, sole-member justification, duplicate creation, version conflicts, evidence visibility/retention, closure prerequisites, review timing, withdrawal, cancellation, reopening and billing rollback. Unit tests cover overdue derivation, combined filtering, CSV escaping and workspace reminder destinations.
