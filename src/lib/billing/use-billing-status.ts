"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export type BillingStatus = {
  active: boolean;
  readOnly: boolean;
  plan: string | null;
};

export function useBillingStatus() {
  const { user, userProfile } = useAuth();
  return useQuery<BillingStatus>({
    queryKey: ["billing-status", user?.uid, userProfile?.organizationId],
    enabled: BILLING_ENABLED && !!user?.uid && !!userProfile?.organizationId,
    staleTime: Infinity,
    // The shared query is checked on sign-in and refreshed when billing is opened.
    // Override the application-wide polling default for this query.
    refetchInterval: false,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      const { data, error } = await getSupabase().auth.getSession();
      if (error || !data.session) throw error ?? new Error("No session");
      const response = await fetch("/api/billing/status", {
        headers: { Authorization: "Bearer " + data.session.access_token },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Billing status unavailable");
      return response.json();
    },
  });
}

export function isIndividualPlan(plan: string | null | undefined) {
  return plan === "individual_starter" || plan === "individual_professional";
}
