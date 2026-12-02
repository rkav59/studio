import { NextRequest, NextResponse } from "next/server";
import { billingDb } from "@/lib/billing/server";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

import { cleanupExpiredSubscriptionChats } from "@/lib/mimo/chat-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!BILLING_ENABLED) return NextResponse.json({ skipped: "billing_disabled" });

  try {
    await cleanupExpiredSubscriptionChats();
    const { data, error } = await billingDb().rpc("purge_expired_subscription_data");
    if (error) throw error;
    return NextResponse.json({ purgedRecords: data ?? 0 });
  } catch {
    return NextResponse.json({ error: "Retention purge failed." }, { status: 500 });
  }
}
