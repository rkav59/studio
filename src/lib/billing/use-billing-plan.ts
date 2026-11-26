"use client";

import { useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export function useBillingPlan() {
  const { data, isPending, isError } = useBillingStatus();
  const loading = BILLING_ENABLED && isPending;
  const failed = BILLING_ENABLED && isError;
  return {
    plan: data?.plan ?? null,
    loading,
    failed,
    blocksStarterBulkExport: BILLING_ENABLED && (loading || failed || data?.plan === "individual_starter"),
  };
}
