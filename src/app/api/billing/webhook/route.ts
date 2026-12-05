import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { billingDb } from "@/lib/billing/server";
import { dodoRequest, productPlan } from "@/lib/billing/products";

export const runtime = "nodejs";

function verify(body: string, request: NextRequest) {
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET;
  const id = request.headers.get("webhook-id");
  const timestamp = request.headers.get("webhook-timestamp");
  const signature = request.headers.get("webhook-signature");
  if (!secret || !id || !timestamp || !signature) return false;
  if (!/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(id + "." + timestamp + "." + body).digest();
  return signature.split(" ").some(part => {
    if (!part.startsWith("v1,")) return false;
    const provided = Buffer.from(part.slice(3), "base64");
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verify(raw, request)) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  try {
    const payload = JSON.parse(raw);
    const event = String(payload.type ?? "");
    if (event === "payment.failed" && payload.data?.charge_type === "plan_change" &&
        payload.data?.status === "failed" && typeof payload.data?.subscription_id === "string" &&
        Number.isFinite(Date.parse(payload.data?.created_at))) {
      // A delayed failure must never unlock a newer attempt. Renewal/setup failures are unrelated.
      const { error: failureError } = await billingDb().from("billing_plan_change_requests")
        .update({ state: "failed" }).eq("subscription_id", payload.data.subscription_id)
        .eq("state", "processing").lte("created_at", payload.data.created_at);
      if (failureError) throw failureError;
      return NextResponse.json({ received: true });
    }
    if (!event.startsWith("subscription.")) return NextResponse.json({ received: true });

    const subscriptionId = payload.data?.subscription_id;
    if (typeof subscriptionId !== "string") return NextResponse.json({ received: true });
    // Read current provider state so late events cannot restore an old tier or checkout metadata.
    const provider = await dodoRequest("/subscriptions/" + encodeURIComponent(subscriptionId));
    if (!provider.ok) throw new Error("Subscription reconciliation unavailable");
    const subscription = await provider.json();
    const metadata = subscription.metadata ?? {};
    const org = metadata.organization_id;
    const product = productPlan(subscription.product_id);
    if (!product) throw new Error("Unknown subscription product");
    if (typeof org !== "string" || typeof subscriptionId !== "string") {
      return NextResponse.json({ received: true });
    }

    const status = String(subscription.status ?? "pending").toLowerCase();
    const allowed = ["active", "on_hold", "pending", "failed", "cancelled", "expired", "past_due", "paused"];
    if (!allowed.includes(status)) return NextResponse.json({ received: true });

    const db = billingDb();
    const webhookId = request.headers.get("webhook-id");
    if (!webhookId) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    const { data: processedEvent, error: processedLookupError } = await db.from("billing_webhook_events")
      .select("webhook_id")
      .eq("webhook_id", webhookId)
      .maybeSingle();
    if (processedLookupError) throw processedLookupError;
    if (processedEvent) return NextResponse.json({ received: true });

    const { data: current, error: lookupError } = await db.from("organization_subscriptions")
      .select("dodo_subscription_id")
      .eq("organization_id", org)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (current?.dodo_subscription_id && current.dodo_subscription_id !== subscriptionId) {
      return NextResponse.json({ received: true });
    }

    const periodEnd = subscription.next_billing_date ?? subscription.current_period_end ?? null;
    const trialStartedAt = subscription.trial_period_days && metadata.trial_started_at
      ? (subscription.created_at ?? subscription.start_date ?? metadata.trial_started_at)
      : null;
    const trialEndsAt = trialStartedAt
      ? new Date(Date.parse(trialStartedAt) + 30 * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const isEnded = status === "cancelled" || status === "expired";
    const retentionBase = periodEnd && Date.parse(periodEnd) > Date.now() ? periodEnd : new Date().toISOString();
    const retainUntil = isEnded
      ? new Date(Date.parse(retentionBase) + 90 * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const { error } = await db.from("organization_subscriptions").upsert({
      organization_id: org,
      dodo_subscription_id: subscriptionId,
      dodo_customer_id: subscription.customer?.customer_id ?? subscription.customer_id ?? null,
      plan_id: product.plan,
      billing_interval: product.interval,
      seat_count: Number(subscription.quantity ?? 1),
      status,
      current_period_end: periodEnd,
      trial_started_at: trialStartedAt,
      trial_ends_at: trialEndsAt,
      cancel_at_period_end: Boolean(subscription.cancel_at_next_billing_date),
      cancelled_at: isEnded ? new Date().toISOString() : null,
      retain_until: retainUntil,
      updated_at: new Date().toISOString(),
    }, { onConflict: "organization_id" });
    if (error) throw error;

    const { error: changeError } = await db.from("billing_plan_change_requests")
      .update({ state: "completed" }).eq("subscription_id", subscriptionId)
      .eq("product_id", subscription.product_id).eq("quantity", Number(subscription.quantity ?? 1))
      .eq("state", "processing");
    if (changeError) throw changeError;

    // A pending/failed setup has not started a trial. Consume its reservation only
    // after the provider confirms subscription access, never from a return URL.
    if (metadata.trial_started_at && ["active", "on_hold"].includes(status)) {
      const { error: claimLinkError } = await db.from("subscription_trial_claims")
        .update({ subscription_id: subscriptionId })
        .eq("organization_id", org)
        .is("subscription_id", null);
      if (claimLinkError) throw claimLinkError;
    }

    const { error: eventLogError } = await db.from("billing_webhook_events").insert({
      webhook_id: webhookId,
      event_type: event,
    });
    if (eventLogError && eventLogError.code !== "23505") throw eventLogError;
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
