import { NextRequest, NextResponse } from "next/server";
import { billingDb, billingIdentity } from "@/lib/billing/server";
import { pendingTrialCheckout, trialEligibility, type TrialClaim } from "@/lib/billing/trial-checkout";
import { dodoRequest } from "@/lib/billing/products";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export const runtime = "nodejs";

type PlanId = "individual_starter" | "individual_professional" | "organization";
type Interval = "monthly" | "annual";

const productEnv: Record<PlanId, Record<Interval, string>> = {
  individual_starter: { monthly: "DODO_PRODUCT_INDIVIDUAL_STARTER_MONTHLY", annual: "DODO_PRODUCT_INDIVIDUAL_STARTER_ANNUAL" },
  individual_professional: { monthly: "DODO_PRODUCT_INDIVIDUAL_PROFESSIONAL_MONTHLY", annual: "DODO_PRODUCT_INDIVIDUAL_PROFESSIONAL_ANNUAL" },
  organization: { monthly: "DODO_PRODUCT_ORGANIZATION_MONTHLY", annual: "DODO_PRODUCT_ORGANIZATION_ANNUAL" },
};

export async function POST(request: NextRequest) {
  if (!BILLING_ENABLED) {
    return NextResponse.json({ error: "Subscriptions are not enabled yet." }, { status: 503 });
  }

  let reservedClaimId: number | null = null;
  let providerRequestStarted = false;
  let identity: Awaited<ReturnType<typeof billingIdentity>> = null;
  try {
    identity = await billingIdentity(request.headers.get("authorization"));
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (identity.developerOrganizationExempt) {
      return NextResponse.json({ error: "This developer organisation has subscription-free access." }, { status: 409 });
    }
    if (identity.role !== "admin") {
      return NextResponse.json({ error: "Only an organisation administrator can manage billing." }, { status: 403 });
    }

    const input = await request.json();
    const planId = input?.planId as PlanId;
    const interval = input?.interval as Interval;
    if (!Object.prototype.hasOwnProperty.call(productEnv, planId) || !(interval === "monthly" || interval === "annual")) {
      return NextResponse.json({ error: "Choose a valid plan and billing interval." }, { status: 400 });
    }

    const db = billingDb();
    const [{ count: seatCountResult, error: profileError }, { data: existing, error: subscriptionError }] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }).eq("organization_id", identity.organizationId).eq("active", true),
      db.from("organization_subscriptions").select("status,dodo_subscription_id,current_period_end").eq("organization_id", identity.organizationId).maybeSingle(),
    ]);
    if (profileError || subscriptionError) throw profileError ?? subscriptionError;
    const seatCount = planId === "organization" ? Math.max(2, seatCountResult ?? 0) : (seatCountResult ?? 0);
    if (planId.startsWith("individual_") && seatCount !== 1) {
      return NextResponse.json({ error: "Individual plans are available only to a one-seat workspace." }, { status: 409 });
    }


    const stillInPaidPeriod = existing?.current_period_end && Date.parse(existing.current_period_end) > Date.now();
    if (existing?.dodo_subscription_id && (
      ["active", "on_hold", "pending", "past_due", "paused"].includes(existing.status) ||
      (existing.status === "cancelled" && stillInPaidPeriod)
    )) {
      return NextResponse.json({ error: "A subscription already exists for this workspace. Manage it from Billing." }, { status: 409 });
    }

    const key = process.env.DODO_PAYMENTS_API_KEY;
    const product = process.env[productEnv[planId][interval]];
    const origin = process.env.NEXT_PUBLIC_APP_URL;
    if (!key || !product || !origin) {
      return NextResponse.json({ error: "Billing is not fully configured. Contact support." }, { status: 503 });
    }

    const { data: priorClaims, error: claimLookupError } = await db.from("subscription_trial_claims")
      .select("id,organization_id,subscription_id,claimed_at,checkout_session")
      .or(`user_id.eq.${identity.user.id},organization_id.eq.${identity.organizationId}`);
    if (claimLookupError) throw claimLookupError;
    const claims = (priorClaims ?? []) as TrialClaim[];
    const trialAvailable = trialEligibility(claims).trialAvailable;
    const pending = trialAvailable ? claims[0] : undefined;
    if (pending) {
      let provider;
      if (pending.organization_id === identity.organizationId && pending.checkout_session) {
        const response = await dodoRequest("/checkouts/" + encodeURIComponent(pending.checkout_session.id));
        if (response.status === 404 && Date.now() - Date.parse(pending.claimed_at) > 25 * 60 * 60 * 1000) {
          provider = { payment_id: null, payment_status: null };
        } else {
          if (!response.ok) throw new Error("Checkout verification unavailable");
          provider = await response.json();
          if (provider.id !== pending.checkout_session.id) throw new Error("Checkout verification mismatch");
        }
      }
      const decision = pendingTrialCheckout(pending, identity.organizationId,
        { planId, interval, quantity: planId === "organization" ? seatCount : 1 }, provider);
      if (decision === "resume") {
        return NextResponse.json({ checkoutUrl: pending.checkout_session!.url, trialAvailable: true });
      }
      if (decision !== "replace") {
        const error = decision === "different-plan"
          ? "An unfinished trial checkout already exists for another plan or seat count. Resume your original selection, or wait for that checkout to expire before changing it."
          : decision === "other-workspace"
            ? "Your trial checkout is pending in another workspace. Complete it there before starting another."
            : "Your trial checkout is still pending confirmation. No trial has been used. Refresh billing shortly; an abandoned checkout can be retried after its payment link expires.";
        return NextResponse.json({ error }, { status: 409 });
      }
      // Compare by reservation id and unlinked state; never delete a newly confirmed trial.
      const removed = await db.from("subscription_trial_claims").delete()
        .eq("id", pending.id).is("subscription_id", null).select("id");
      if (removed.error) throw removed.error;
      if (!removed.data?.length) return NextResponse.json({ error: "Billing changed. Refresh before trying again." }, { status: 409 });
    }

    if (trialAvailable) {
      const claim = await db.from("subscription_trial_claims").insert({
        user_id: identity.user.id, organization_id: identity.organizationId,
        claimed_at: new Date().toISOString(),
      }).select("id").single();
      // A concurrent request must never silently become an immediate paid checkout.
      if (claim.error?.code === "23505") {
        return NextResponse.json({ error: "Another checkout is already in progress. Refresh billing and try again." }, { status: 409 });
      }
      if (claim.error) throw claim.error;
      reservedClaimId = claim.data.id;
    }

    const endpoint = process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
      ? "https://live.dodopayments.com"
      : "https://test.dodopayments.com";
    const trialStartedAt = trialAvailable ? new Date().toISOString() : undefined;
    providerRequestStarted = true;
    const checkoutResponse = await fetch(endpoint + "/checkouts", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_cart: [{ product_id: product, quantity: planId === "organization" ? seatCount : 1 }],
        customer: { email: identity.user.email },
        ...(trialAvailable ? { subscription_data: { trial_period_days: 30 } } : {}),
        metadata: {
          organization_id: identity.organizationId,
          user_id: identity.user.id,
          plan_id: planId,
          billing_interval: interval,
          seat_count: String(seatCount),
          ...(trialStartedAt ? { trial_started_at: trialStartedAt } : {}),
        },
        return_url: new URL("/billing?checkout=returned", origin).toString(),
        cancel_url: new URL("/billing?checkout=cancelled", origin).toString(),
      }),
      signal: AbortSignal.timeout(20000), cache: "no-store",
    });

    if (!checkoutResponse.ok) {
      if (reservedClaimId !== null && [400, 401, 403, 404, 422].includes(checkoutResponse.status)) {
        await db.from("subscription_trial_claims").delete().eq("id", reservedClaimId).is("subscription_id", null);
      }
      return NextResponse.json({ error: "Checkout could not be created. Please try again." }, { status: 502 });
    }
    const result = await checkoutResponse.json();
    if (typeof result.session_id !== "string" || typeof result.checkout_url !== "string" || !result.checkout_url.startsWith("https://")) {
      return NextResponse.json({ error: "The payment provider returned an invalid checkout link." }, { status: 502 });
    }
    if (reservedClaimId !== null) {
      const saved = await db.from("subscription_trial_claims").update({
        checkout_session: { id: result.session_id, url: result.checkout_url, planId, interval,
          quantity: planId === "organization" ? seatCount : 1 },
      }).eq("id", reservedClaimId).is("subscription_id", null).select("id");
      if (saved.error || !saved.data?.length) throw saved.error ?? new Error("Checkout reservation changed");
    }
    return NextResponse.json({ checkoutUrl: result.checkout_url, trialAvailable });
  } catch {
    if (reservedClaimId !== null && identity && !providerRequestStarted) {
      await billingDb().from("subscription_trial_claims").delete()
        .eq("id", reservedClaimId).is("subscription_id", null);
    }
    return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
  }
}
