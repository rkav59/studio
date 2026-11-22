# Occupational health privacy remediation (staging only)

Status: in progress. This branch must not be deployed with identifiable employee medical data until the security and legal review is complete.

## Non-negotiable constraints
- Preserve existing medical records; never silently erase clinical fields or overwrite historical values.
- Existing `medicalTestRecords` are legacy sensitive records, not an approved general-purpose occupational health register.
- Do not widen the existing owner-only RLS policy to organisation-wide access.
- Do not treat the SHE officer or organisation administrator role as authorisation to read clinical findings.
- Do not submit clinical or identifying employee health information to AI providers.
- Disable or gate clinical entry and access until separate authorisation, retention and data-processing arrangements are validated.

## Required architecture
1. Create a purpose-limited occupational fitness register with employee ID, examination type/date, fitness outcome (fit, fit with restrictions, temporarily unfit, pending, not assessed), restrictions necessary for work, expiry and review date. No clinical diagnosis or laboratory values.
2. Put clinical findings in an independently protected schema with clinician-only access and audit trails, or omit clinical storage from the initial release.
3. Implement server-enforced organisation scoping, clinician verification, granular permissions, record access audit and controlled disclosure of fitness outcomes.
4. Define data controller/processor roles, lawful basis, notices, retention schedules, deletion/rectification and cross-border transfers per jurisdiction.
5. Review incident investigations, exports, KPI aggregation, browser caches, offline outbox, search, AI prompts and logs for health-data leakage.
6. Prepare a tested, reversible migration from legacy JSONB records. Preserve original data securely until authorised migration and retention decisions are made.
7. Test denied access across organisations, roles, former members and administrators; test backups, exports, offline data and AI rejection paths.

## First code change
Removed keyword-based inference of follow-up need from free-text clinical results in the medical test form. The follow-up field remains manually controlled. This change is not a clinical security boundary.

## Release gate
No production deployment until migrations, tests, regulatory review and a hosted security verification pass.