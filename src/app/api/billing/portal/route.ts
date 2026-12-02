import { NextRequest, NextResponse } from "next/server";
import { billingDb, billingIdentity } from "@/lib/billing/server";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
function failure(error: string, status: number, code: string) {
  return NextResponse.json({ error, code }, { status, headers });
}
export async function POST(request: NextRequest) {
  if (!BILLING_ENABLED) return failure("Billing is not enabled yet.",503,"BILLING_DISABLED");
  try {
    const identity = await billingIdentity(request.headers.get("authorization"));
    if (!identity) return failure("Sign in again to manage your subscription.",401,"UNAUTHORIZED");
    if (identity.role !== "admin") return failure("Only organisation administrators can manage billing.",403,"BILLING_ADMIN_REQUIRED");

    const key=process.env.DODO_PAYMENTS_API_KEY,origin=process.env.NEXT_PUBLIC_APP_URL;
    if (!key || !origin) return failure("Billing is not fully configured.",503,"BILLING_NOT_CONFIGURED");
    const {data:subscription,error}=await billingDb().from("organization_subscriptions")
      .select("dodo_customer_id").eq("organization_id",identity.organizationId).maybeSingle();
    if(error)throw error;
    if(!subscription?.dodo_customer_id)return failure("No customer billing profile is available yet.",404,"BILLING_PROFILE_MISSING");

    // Portal access is customer-based and remains available for zero-value/discounted subscriptions.
    const live=process.env.DODO_PAYMENTS_ENVIRONMENT==="live_mode";
    const endpoint=live?"https://live.dodopayments.com":"https://test.dodopayments.com";
    const params=new URLSearchParams({return_url:new URL("/billing",origin).toString(),send_email:"false"});
    const response=await fetch(endpoint+"/customers/"+encodeURIComponent(subscription.dodo_customer_id)+"/customer-portal/session?"+params.toString(),{
      method:"POST",headers:{Authorization:"Bearer "+key,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000),
    });
    if(!response.ok){
      // Fixed diagnostic metadata only: never log keys, customer details, provider bodies or portal links.
      console.warn("billing_portal_provider_failure",{status:response.status,environment:live?"live_mode":"test_mode"});
      if(response.status===403)return failure("The payment provider has restricted customer portal access. Ask your administrator to enable Customers write access on the billing API key.",502,"PORTAL_PERMISSION_DENIED");
      if(response.status===401)return failure("The payment provider could not authenticate billing access. Please contact your administrator.",502,"PORTAL_AUTHENTICATION_FAILED");
      if(response.status===404)return failure("The payment provider could not find this billing profile. Please contact your administrator.",502,"PORTAL_CUSTOMER_UNAVAILABLE");
      if(response.status===429)return failure("The billing portal is busy. Please try again shortly.",503,"PORTAL_RATE_LIMITED");
      return failure("The payment provider could not open the billing portal. Please try again shortly.",502,"PORTAL_PROVIDER_ERROR");
    }
    const result=await response.json();
    const value=result.link??result.url;
    let url:URL;try{url=new URL(value);if(url.protocol!=="https:"||url.username||url.password)throw Error();}catch{return failure("The provider returned an invalid billing link.",502,"PORTAL_LINK_INVALID");}
    return NextResponse.json({url:url.toString()},{headers});
  }catch{
    console.warn("billing_portal_request_failed",{reason:"network_or_server_failure"});
    return failure("The billing portal is temporarily unavailable. Please check your session and try again.",503,"PORTAL_UNAVAILABLE");
  }
}
