# SHEiQpro subscription billing rollout

The subscription implementation is intentionally off by default. Do not enable it in production until the Dodo catalog, webhook, Supabase migration, Resend mail settings, and the existing-workspace transition have been reviewed.

## Dodo product catalog

Create six recurring USD products in Dodo. Annual amounts include the proposal's 15% discount.

| Product | Monthly | Annual |
| --- | ---: | ---: |
| Starter (one user) | $9.00 | $91.80 |
| Professional (one user) | $19.00 | $193.80 |
| Business, per active seat | $29.00 | $295.80 |

Organization checkout multiplies the product quantity by active seats and rejects workspaces with fewer than two active seats. Individual plans require exactly one active seat. Use separate monthly and annual products and verify each recurring interval and amount in Dodo before setting product IDs. Keep the products configured with no product-level trial: SHEiQpro supplies 30 trial days only to eligible first-time checkouts, and returning customers must be charged immediately.

Enable Dodo's trial-misuse prevention for these products as an additional control. SHEiQpro also records one trial claim per authenticated user and organization. The checkout session requests a 30-day trial and collects payment details through Dodo's hosted checkout.

## Required Vercel environment variables

Set these as server-side secrets in the environments where billing is intended to run:

- `DODO_PAYMENTS_API_KEY`
- `DODO_PAYMENTS_WEBHOOK_SECRET`
- `DODO_PAYMENTS_ENVIRONMENT` as `test_mode` or `live_mode`
- `DODO_PRODUCT_INDIVIDUAL_STARTER_MONTHLY`
- `DODO_PRODUCT_INDIVIDUAL_STARTER_ANNUAL`
- `DODO_PRODUCT_INDIVIDUAL_PROFESSIONAL_MONTHLY`
- `DODO_PRODUCT_INDIVIDUAL_PROFESSIONAL_ANNUAL`
- `DODO_PRODUCT_ORGANIZATION_MONTHLY`
- `DODO_PRODUCT_ORGANIZATION_ANNUAL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_BILLING_TRIAL_TEMPLATE_ID`, and a strong `CRON_SECRET`
- `NEXT_PUBLIC_APP_URL` set to the canonical SHEiQpro origin

Keep `NEXT_PUBLIC_BILLING_ENABLED=false` until rollout review is complete. Never expose the Dodo API key, webhook secret, service role key, Resend key, or cron secret to the browser.

## Provider and database setup

1. Apply `supabase/migrations/20261124090000_proposal_subscription_billing.sql`.
2. Add a Dodo webhook pointing to `/api/billing/webhook` and subscribe to all `subscription.*` events. Put its signing secret in `DODO_PAYMENTS_WEBHOOK_SECRET`.
3. Verify trial checkout, first charge timing, renewal, period-end cancellation, and webhook delivery in Dodo test mode.
4. Verify Vercel schedules invoke `/api/cron/billing-trial-reminders` and `/api/cron/billing-retention-purge` with the configured cron secret. The trial notice route sends the published Resend template identified by `RESEND_BILLING_TRIAL_TEMPLATE_ID`; it supplies all template variables and an idempotency key per organization, notice type, and trial end.
5. Plan a cutover for existing free workspaces. The database write guard is controlled independently by `public.subscription_billing_control.enabled`; switching it on blocks writes for organizations without an entitled subscription. Do not enable that row until an existing-customer migration/grace plan is in place.
6. After validation, enable the Supabase billing control and the Vercel `NEXT_PUBLIC_BILLING_ENABLED` flag together, then redeploy and check a live subscription from checkout through cancellation.

The application marks data read-only for 90 days after the subscription period ends and runs a daily purge for operational records and contractor-document files. Configure and verify the Supabase backup retention separately; provider backups can remain for up to 30 additional days. The organization remains responsible for exporting and retaining SHE records required by its applicable laws.
