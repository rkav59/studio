/**
 * Billing rollout switch. Keep false until Dodo product IDs, webhook signing,
 * the proposal migration, and Supabase billing-control enforcement are configured.
 */
export const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
