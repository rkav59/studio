import { NextRequest, NextResponse } from "next/server";
import { billingDb, billingIdentity } from "@/lib/billing/server";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!BILLING_ENABLED) return NextResponse.json({ error: "Billing is not enabled yet." }, { status: 503 });
  try {
    const identity = await billingIdentity(request.headers.get("authorization"));
    if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (identity.role !== "admin") return NextResponse.json({ error: "Only organisation administrators can manage billing." }, { status: 403 });

    const key = process.env.DODO_PAYMENTS_API_KEY;
    const origin = process.env.NEXT_PUBLIC_APP_URL;
    if (!key || !origin) return NextResponse.json({ error: "Billing is not fully configured." }, { status: 503 });

    const { data: subscription, error } = await billingDb().from("organization_subscriptions")
      .select("dodo_customer_id")
      .eq("organization_id", identity.organizationId)
      .maybeSingle();
    if (error) throw error;
    if (!subscription?.dodo_customer_id) return NextResponse.json({ error: "No customer billing profile is available yet." }, { status: 404 });

    const endpoint = process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
      ? "https://live.dodopayments.com"
      : "https://test.dodopayments.com";
    const params = new URLSearchParams({
      return_url: new URL("/billing", origin).toString(),
      send_email: "false",
    });
    const response = await fetch(
      endpoint + "/customers/" + encodeURIComponent(subscription.dodo_customer_id) + "/customer-portal/session?" + params.toString(),
      { method: "POST", headers: { Authorization: "Bearer " + key }, cache: "no-store" },
    );
    if (!response.ok) return NextResponse.json({ error: "The billing portal could not be opened." }, { status: 502 });
    const result = await response.json();
    const url = result.link ?? result.url;
    if (typeof url !== "string" || !url.startsWith("https://")) {
      return NextResponse.json({ error: "The provider returned an invalid billing link." }, { status: 502 });
    }
    return NextResponse.json({ url });
  } catch {
    return NextResponse.json({ error: "Billing portal unavailable." }, { status: 503 });
  }
}
