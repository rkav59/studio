import { NextRequest, NextResponse } from "next/server";
import { billingDb, billingIdentity, isEntitled } from "@/lib/billing/server";
import { trialEligibility } from "@/lib/billing/trial-checkout";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const identity = await billingIdentity(request.headers.get("authorization"));
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (!BILLING_ENABLED) {
      return NextResponse.json({ active: true, readOnly: false, status: "billing_setup", plan: null, trialAvailable: true, exemption: true }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (identity.developerOrganizationExempt) {
      return NextResponse.json({ active: true, readOnly: false, status: "developer_organization", plan: "developer_organization", trialAvailable: false, exemption: true }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    const { data, error } = await billingDb().from("organization_subscriptions")
      .select("status,current_period_end,plan_id,billing_interval,seat_count,trial_started_at,trial_ends_at,cancel_at_period_end,retain_until")
      .eq("organization_id", identity.organizationId)
      .maybeSingle();
    if (error) throw error;
    const { data: trialClaims, error: claimError } = await billingDb().from("subscription_trial_claims")
      .select("subscription_id")
      .or(`user_id.eq.${identity.user.id},organization_id.eq.${identity.organizationId}`);
    if (claimError) throw claimError;
    const { trialAvailable, trialCheckoutPending } = trialEligibility(trialClaims ?? []);
    const active = isEntitled(data);
    const readOnly = !active && Boolean(data?.retain_until && Date.parse(data.retain_until) > Date.now());
    return NextResponse.json({
      canManageBilling: identity.role === "admin",
      active, readOnly, status: data?.status ?? "inactive", plan: data?.plan_id ?? null, trialAvailable, trialCheckoutPending,
      interval: data?.billing_interval ?? null, seatCount: data?.seat_count ?? null,
      currentPeriodEnd: data?.current_period_end ?? null, trialStartedAt: data?.trial_started_at ?? null,
      trialEndsAt: data?.trial_ends_at ?? null, cancelAtPeriodEnd: data?.cancel_at_period_end ?? false,
      retainUntil: data?.retain_until ?? null, exemption: false,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Billing status unavailable" }, { status: 503 });
  }
}
