import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { billingDb, billingIdentity } from "@/lib/billing/server";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";
import { productEnv, productPlan, dodoRequest, type PlanId, type BillingInterval } from "@/lib/billing/products";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 409) => NextResponse.json({ error }, { status, headers });
type Quote = {
  id: string; user: string; org: string; subscription: string; source: string;
  planId: PlanId; interval: BillingInterval; quantity: number; amount: number;
  currency: string; recurring: number; recurringCurrency: string; expires: number;
};
function sign(value: string) {
  return createHmac("sha256", process.env.DODO_PAYMENTS_API_KEY!).update("plan-change:" + value).digest("base64url");
}
function sourceState(current: Record<string, unknown>) {
  return JSON.stringify([current.product_id, current.quantity, current.next_billing_date,
    current.status, current.cancel_at_next_billing_date, current.discount_id, current.discounts]);
}
function unpack(token: unknown): Quote | null {
  try {
    if (typeof token !== "string" || token.length > 16000) return null;
    const [data, signature] = token.split(".");
    const actual = Buffer.from(signature ?? ""), expected = Buffer.from(sign(data));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const quote = JSON.parse(Buffer.from(data, "base64url").toString()) as Quote;
    return quote.expires > Date.now() ? quote : null;
  } catch { return null; }
}
export async function POST(request: NextRequest) {
  if (!BILLING_ENABLED) return fail("Billing is not enabled.", 503);
  try {
    const identity = await billingIdentity(request.headers.get("authorization"));
    if (!identity) return fail("Sign in again to change your plan.", 401);
    // Connector/OAuth grants must not authorize charges through the app's billing API.
    const jwt = request.headers.get("authorization")?.split(".")[1];
    if (!jwt || JSON.parse(Buffer.from(jwt, "base64url").toString()).client_id) return fail("Use your SHEiQpro account session to manage billing.", 403);
    if (identity.role !== "admin") return fail("Only organisation administrators can change plans.", 403);
    if (identity.developerOrganizationExempt) return fail("This developer workspace has subscription-free access.");
    const input = await request.json();
    const confirming = input.action === "confirm";
    if (!confirming && input.action !== "preview") return fail("Choose preview or confirm.", 400);
    const quote = confirming ? unpack(input.token) : null;
    if (confirming && (!quote || quote.user !== identity.user.id || quote.org !== identity.organizationId)) return fail("This price review has expired. Review the plan again.");
    const planId = (quote?.planId ?? input.planId) as PlanId;
    const interval = (quote?.interval ?? input.interval) as BillingInterval;
    if (!Object.prototype.hasOwnProperty.call(productEnv, planId) || !["monthly", "annual"].includes(interval)) return fail("Choose a valid plan and billing period.", 400);
    const product = process.env[productEnv[planId][interval]];
    if (!product || !process.env.DODO_PAYMENTS_API_KEY) return fail("This billing option is not configured.", 503);
    const db = billingDb();
    const [{ data: subscription, error: subError }, { count, error: countError }] = await Promise.all([
      db.from("organization_subscriptions").select("dodo_subscription_id").eq("organization_id", identity.organizationId).maybeSingle(),
      db.from("profiles").select("id", { count: "exact", head: true }).eq("organization_id", identity.organizationId).eq("active", true),
    ]);
    if (subError || countError) throw subError ?? countError;
    if (!subscription?.dodo_subscription_id) return fail("Start a subscription before changing plans.");
    if (planId !== "organization" && count !== 1) return fail("Starter and Professional support one user. Deactivate additional workspace members in User Management before switching.");
    const quantity = planId === "organization" ? Math.max(2, count ?? 0) : 1;
    const id = subscription.dodo_subscription_id as string;
    const path = "/subscriptions/" + encodeURIComponent(id);
    const detail = await dodoRequest(path);
    if (!detail.ok) return fail("The payment provider could not load your subscription. Please try again.", 502);
    const current = await detail.json();
    if (current.metadata?.organization_id !== identity.organizationId) return fail("The subscription does not belong to this workspace.", 403);
    const sourcePlan = productPlan(current.product_id);
    if (!sourcePlan) return fail("Your current billing product needs administrator review.");
    if (current.status !== "active") return fail("Resolve or resume your current subscription in Manage subscription before changing plans.");
    if (current.cancel_at_next_billing_date) return fail("Resume your subscription in Manage subscription before changing plans.");
    if (current.product_id === product && Number(current.quantity) === quantity) return fail("This is already your current plan and billing period.");
    if (confirming && (quote!.subscription !== id || quote!.source !== sourceState(current) || quote!.quantity !== quantity)) return fail("Your subscription or workspace members changed. Review the updated price.");
    const body = {
      product_id: product, quantity,
      proration_billing_mode: sourcePlan.interval === interval ? "prorated_immediately_keep_cycle" : "prorated_immediately",
      on_payment_failure: "prevent_change",
      metadata: { ...current.metadata, plan_id: planId, billing_interval: interval, seat_count: String(quantity) },
    };
    // A successful provider response means accepted, not paid: access is changed only by canonical subscription sync.
    const previewResponse = await dodoRequest(path + "/change-plan/preview", body);
    if (!previewResponse.ok) return fail("The provider cannot price this change right now. Check for an unfinished change or payment in Manage subscription, then retry.", 502);
    const preview = await previewResponse.json();
    const summary = preview.immediate_charge?.summary;
    const next = preview.new_plan;
    if (!summary || !next || !Number.isFinite(summary.total_amount) || !Number.isFinite(next.recurring_pre_tax_amount) ||
        typeof summary.currency !== "string" || typeof next.currency !== "string") return fail("The provider returned an incomplete price review.", 502);
    if (!confirming) {
      const value: Quote = { id: randomUUID(), user: identity.user.id, org: identity.organizationId, subscription: id,
        source: sourceState(current), planId, interval, quantity,
        amount: summary.total_amount, currency: summary.currency,
        recurring: next.recurring_pre_tax_amount, recurringCurrency: next.currency, expires: Date.now() + 5 * 60 * 1000 };
      const data = Buffer.from(JSON.stringify(value)).toString("base64url");
      return NextResponse.json({ token: data + "." + sign(data), planId, interval, quantity,
        amount: value.amount, currency: value.currency, recurring: value.recurring, recurringCurrency: value.recurringCurrency,
        nextBillingDate: next.next_billing_date,
        credit: summary.customer_credits ?? 0, creditCurrency: summary.customer_credits_currency ?? summary.currency,
        discountChanged: JSON.stringify(current.discounts?.map((d: { discount_id: string }) => d.discount_id) ?? current.discount_id ?? null)
          !== JSON.stringify(next.discounts?.map((d: { discount_id: string }) => d.discount_id) ?? next.discount_id ?? null),
        trialEnds: Boolean(current.trial_period_days && !next.trial_period_days),
      }, { headers });
    }
    if (summary.currency !== quote!.currency || summary.total_amount > quote!.amount ||
        next.recurring_pre_tax_amount !== quote!.recurring || next.currency !== quote!.recurringCurrency) return fail("The price has changed. Review the new price before confirming.");
    // Durable single-use confirmation + one in-flight change per subscription. Never retry an uncertain charge automatically.
    const reservation = await db.from("billing_plan_change_requests").insert({
      id: quote!.id, organization_id: identity.organizationId, subscription_id: id, product_id: product, quantity,
    });
    if (reservation.error?.code === "23505") return fail("This change was already submitted or another change is being processed. Refresh your subscription.");
    if (reservation.error) throw reservation.error;
    let response: Response;
    try { response = await dodoRequest(path + "/change-plan", body); }
    catch { return fail("The provider has not confirmed the result yet. Refresh your subscription before taking further action.", 503); }
    if (!response.ok) {
      // 5xx may follow a submitted charge; retain the lock until provider reconciliation.
      if (response.status < 500) {
        const released = await db.from("billing_plan_change_requests").update({ state: "failed" }).eq("id", quote!.id);
        if (released.error) throw released.error;
      }
      return fail("The provider did not confirm the plan change. Check your subscription and payment method in Manage subscription.", 502);
    }
    return NextResponse.json({ accepted: true, message: "Plan change submitted. Your plan updates when the payment provider confirms it. Refresh subscription to see the result." }, { headers });
  } catch {
    console.warn("billing_plan_change_request_failed", { reason: "network_or_server_failure" });
    return fail("The plan change could not be completed. Refresh your subscription before retrying.", 503);
  }
}
