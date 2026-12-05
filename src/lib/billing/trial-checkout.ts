export type TrialCheckout = {
  id: string;
  url: string;
  planId: string;
  interval: string;
  quantity: number;
};
export type TrialClaim = {
  id: number;
  organization_id: string;
  subscription_id: string | null;
  claimed_at: string;
  checkout_session: TrialCheckout | null;
};

/** Reserving checkout does not start or consume a trial. */
export function trialEligibility(claims: Pick<TrialClaim, "subscription_id">[]) {
  const used = claims.some(claim => Boolean(claim.subscription_id));
  return {
    trialAvailable: !used,
    trialCheckoutPending: !used && claims.length > 0,
  };
}

export const TRIAL_RESERVATION_MS = 25 * 60 * 60 * 1000;

export function pendingTrialCheckout(
  claim: TrialClaim,
  organizationId: string,
  selection: { planId: string; interval: string; quantity: number },
  provider?: { payment_id?: string | null; payment_status?: string | null },
  now = Date.now(),
): "resume" | "replace" | "wait" | "different-plan" | "other-workspace" {
  if (claim.organization_id !== organizationId) return "other-workspace";
  if (claim.subscription_id) return "wait";
  const age = now - Date.parse(claim.claimed_at);
  // Legacy reservations lack a stored checkout. Wait for its 24-hour link to expire.
  if (!claim.checkout_session) return age > TRIAL_RESERVATION_MS ? "replace" : "wait";
  // Never unlock a completed/processing checkout while its webhook is outstanding.
  if (!provider || provider.payment_id || provider.payment_status) return "wait";
  if (age > TRIAL_RESERVATION_MS) return "replace";
  if (age >= 24 * 60 * 60 * 1000) return "wait";
  const checkout = claim.checkout_session;
  return checkout.planId === selection.planId && checkout.interval === selection.interval
    && checkout.quantity === selection.quantity ? "resume" : "different-plan";
}

export function checkoutReturnNotice(search: string): string {
  const result = new URLSearchParams(search).get("checkout");
  return result === "cancelled"
    ? "Checkout was not completed. Leaving checkout does not end your trial or cancel an existing subscription. Review your subscription details below before trying again."
    : result === "returned"
      ? "You have returned from checkout. Subscription access updates after payment-provider confirmation."
      : "";
}
