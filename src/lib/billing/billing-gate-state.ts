export type BillingAccessSnapshot = {
  active: boolean;
  readOnly?: boolean;
} | undefined;

export type BillingGateState = "loading" | "unavailable" | "active" | "read-only" | "inactive";

/**
 * React Query keeps the last successful data when a background refresh fails.
 * Prefer that confirmed snapshot so a transient error cannot unmount an active
 * form. A confirmed inactive snapshot still blocks access immediately.
 */
export function resolveBillingGateState(
  data: BillingAccessSnapshot,
  isPending: boolean,
  isError: boolean,
): BillingGateState {
  if (data) {
    if (data.active) return "active";
    if (data.readOnly) return "read-only";
    return "inactive";
  }
  if (isPending) return "loading";
  if (isError) return "unavailable";
  return "loading";
}
