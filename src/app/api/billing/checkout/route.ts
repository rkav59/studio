import { NextRequest, NextResponse } from "next/server";
import { billingDb, billingIdentity } from "@/lib/billing/server";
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

  let reservedClaim = false;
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
    const seatCount = seatCountResult ?? 0;
    if (planId.startsWith("individual_") && seatCount !== 1) {
      return NextResponse.json({ error: "Individual plans are available only to a one-seat workspace." }, { status: 409 });
    }
    if (planId === "organization" && seatCount < 2) {
      return NextResponse.json({ error: "Organization plans require at least two active seats." }, { status: 409 });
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

    // Expire only abandoned trial reservations; a reservation linked to a Dodo subscription is permanent.
    await db.from("subscription_trial_claims").delete()
      .or(`user_id.eq.${identity.user.id},organization_id.eq.${identity.organizationId}`)
      .is("subscription_id", null)
      .lt("claimed_at", new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString());

    const { data: priorClaims, error: claimLookupError } = await db.from("subscription_trial_claims")
      .select("id")
      .or(`user_id.eq.${identity.user.id},organization_id.eq.${identity.organizationId}`)
      .limit(1);
    if (claimLookupError) throw claimLookupError;

    let trialAvailable = (priorClaims?.length ?? 0) === 0;
    if (trialAvailable) {
      const claim = await db.from("subscription_trial_claims").insert({
        user_id: identity.user.id,
        organization_id: identity.organizationId,
        claimed_at: new Date().toISOString(),
      });
      if (claim.error?.code === "23505") {
        // Another request won the race; proceed without a trial and never grant a duplicate.
        trialAvailable = false;
      } else if (claim.error) {
        throw claim.error;
      } else {
        reservedClaim = true;
      }
    }

    const endpoint = process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
      ? "https://live.dodopayments.com"
      : "https://test.dodopayments.com";
    const trialStartedAt = trialAvailable ? new Date().toISOString() : undefined;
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
      cache: "no-store",
    });

    if (!checkoutResponse.ok) {
      if (reservedClaim) {
        await db.from("subscription_trial_claims").delete().eq("user_id", identity.user.id).eq("organization_id", identity.organizationId).is("subscription_id", null);
      }
      return NextResponse.json({ error: "Checkout could not be created. Please try again." }, { status: 502 });
    }
    const result = await checkoutResponse.json();
    if (typeof result.checkout_url !== "string" || !result.checkout_url.startsWith("https://")) {
      if (reservedClaim) {
        await db.from("subscription_trial_claims").delete().eq("user_id", identity.user.id).eq("organization_id", identity.organizationId).is("subscription_id", null);
      }
      return NextResponse.json({ error: "The payment provider returned an invalid checkout link." }, { status: 502 });
    }
    return NextResponse.json({ checkoutUrl: result.checkout_url, trialAvailable });
  } catch {
    if (reservedClaim && identity) {
      await billingDb().from("subscription_trial_claims").delete()
        .eq("user_id", identity.user.id).eq("organization_id", identity.organizationId).is("subscription_id", null);
    }
    return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
  }
}
