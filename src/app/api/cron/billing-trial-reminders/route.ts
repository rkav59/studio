import { NextRequest, NextResponse } from "next/server";
import { billingDb } from "@/lib/billing/server";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type NoticeKind = "seven_day" | "one_day" | "trial_ended";
const columns: Record<NoticeKind, string> = {
  seven_day: "trial_reminder_7d_sent_at",
  one_day: "trial_reminder_1d_sent_at",
  trial_ended: "trial_ended_notice_sent_at",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!BILLING_ENABLED) return NextResponse.json({ skipped: "billing_disabled" });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const templateId = process.env.RESEND_BILLING_TRIAL_TEMPLATE_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!apiKey || !from || !templateId || !appUrl) {
    return NextResponse.json({ error: "Trial reminder email is not configured." }, { status: 503 });
  }

  const now = new Date();
  const windows: Array<{ kind: NoticeKind; from: Date; to: Date }> = [
    { kind: "seven_day", from: new Date(now.getTime() + 6 * 86400000), to: new Date(now.getTime() + 7 * 86400000) },
    { kind: "one_day", from: now, to: new Date(now.getTime() + 86400000) },
    { kind: "trial_ended", from: new Date(0), to: now },
  ];

  const db = billingDb();
  let sent = 0;
  const failures: string[] = [];
  for (const window of windows) {
    const field = columns[window.kind];
    const { data: subscriptions, error } = await db.from("organization_subscriptions")
      .select("organization_id,plan_id,billing_interval,seat_count,trial_ends_at")
      .in("status", ["active", "on_hold", "past_due"])
      .not("trial_ends_at", "is", null)
      .gte("trial_ends_at", window.from.toISOString())
      .lt("trial_ends_at", window.to.toISOString())
      .is(field, null);
    if (error) return NextResponse.json({ error: "Could not read trial reminders." }, { status: 500 });

    for (const subscription of subscriptions ?? []) {
      const { data: admins, error: adminError } = await db.from("profiles")
        .select("email,display_name")
        .eq("organization_id", subscription.organization_id)
        .eq("role", "admin").eq("active", true);
      if (adminError) { failures.push(subscription.organization_id); continue; }
      const recipients = [...new Set((admins ?? []).map(a => a.email).filter((email): email is string => typeof email === "string" && email.includes("@")))];
      const trialEnd = new Date(subscription.trial_ends_at).toLocaleString("en", {
        dateStyle: "long", timeStyle: "short", timeZone: "UTC",
      }) + " UTC";
      const seatCount = Number(subscription.seat_count ?? 1);
      const interval = subscription.billing_interval === "annual" ? "annual" : "monthly";
      const perSeat = subscription.plan_id === "individual_starter" ? 9
        : subscription.plan_id === "individual_professional" ? 19 : 29;
      const multiplier = interval === "annual" ? 12 * 0.85 : 1;
      const total = (perSeat * multiplier * (subscription.plan_id === "organization" ? seatCount : 1)).toFixed(2);
      const planName = String(subscription.plan_id ?? "SHEiQpro subscription").replaceAll("_", " ");
      const subject = window.kind === "seven_day" ? "Your SHEiQpro trial ends in 7 days"
        : window.kind === "one_day" ? "Your SHEiQpro trial ends tomorrow"
        : "Your SHEiQpro trial has ended";
      const heading = window.kind === "trial_ended" ? "Your 30-day trial has ended"
        : window.kind === "one_day" ? "Your trial ends tomorrow"
        : "Your trial ends in 7 days";
      const message = window.kind === "trial_ended"
        ? "Your 30-day trial period has ended. Review your current subscription status and next billing date in Billing, and cancel there at any time if you do not want to continue."
        : "No subscription payment is taken before the trial ends. Your selected plan will then renew automatically unless you cancel.";
      const billingUrl = new URL("/billing", appUrl).toString();
      const idempotencyKey = `billing-trial-${subscription.organization_id}-${window.kind}-${new Date(subscription.trial_ends_at).getTime()}`;

      if (recipients.length) {
        try {
          const mail = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + apiKey,
              "Content-Type": "application/json",
              "Idempotency-Key": idempotencyKey,
            },
            body: JSON.stringify({
              from,
              to: recipients,
              subject,
              template: {
                id: templateId,
                variables: {
                  HEADING: escapeHtml(heading),
                  MESSAGE: escapeHtml(message),
                  TRIAL_END: escapeHtml(trialEnd),
                  PLAN: escapeHtml(planName),
                  PRICE_DETAILS: escapeHtml(`$${total} USD per ${interval}${subscription.plan_id === "organization" ? ` for ${seatCount} seats` : ""}, plus applicable taxes.`),
                  BILLING_URL: escapeHtml(billingUrl),
                },
              },
            }),
            cache: "no-store",
          });
          if (!mail.ok) { failures.push(subscription.organization_id); continue; }
        } catch {
          failures.push(subscription.organization_id);
          continue;
        }
      }
      const { error: markError } = await db.from("organization_subscriptions")
        .update({ [field]: new Date().toISOString() })
        .eq("organization_id", subscription.organization_id).is(field, null);
      if (markError) failures.push(subscription.organization_id);
      else sent += 1;
    }
  }
  return NextResponse.json({ sent, failed: failures.length });
}
