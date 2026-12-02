import "server-only";

export const productEnv = {
  individual_starter: { monthly: "DODO_PRODUCT_INDIVIDUAL_STARTER_MONTHLY", annual: "DODO_PRODUCT_INDIVIDUAL_STARTER_ANNUAL" },
  individual_professional: { monthly: "DODO_PRODUCT_INDIVIDUAL_PROFESSIONAL_MONTHLY", annual: "DODO_PRODUCT_INDIVIDUAL_PROFESSIONAL_ANNUAL" },
  organization: { monthly: "DODO_PRODUCT_ORGANIZATION_MONTHLY", annual: "DODO_PRODUCT_ORGANIZATION_ANNUAL" },
} as const;
export type PlanId = keyof typeof productEnv;
export type BillingInterval = "monthly" | "annual";
export function productPlan(product: unknown) {
  if (typeof product !== "string" || !product) return null;
  for (const plan of Object.keys(productEnv) as PlanId[]) {
    for (const interval of ["monthly", "annual"] as const) {
      if (process.env[productEnv[plan][interval]] === product) return { plan, interval };
    }
  }
  return null;
}
export async function dodoRequest(path: string, body?: unknown) {
  const key = process.env.DODO_PAYMENTS_API_KEY;
  if (!key) throw new Error("Billing is not configured.");
  const base = process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
  return fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000), cache: "no-store",
  });
}
