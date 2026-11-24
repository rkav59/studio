"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export function useBillingPlan() {
  const { user, userProfile } = useAuth();
  const [plan, setPlan] = useState<string | null>(null);
  const [loading, setLoading] = useState(BILLING_ENABLED);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    if (!BILLING_ENABLED) {
      setPlan(null);
      setLoading(false);
      setFailed(false);
      return;
    }
    if (!user?.uid || !userProfile?.organizationId) {
      setLoading(true);
      return;
    }

    setLoading(true);
    setFailed(false);
    getSupabase().auth.getSession().then(async ({ data }) => {
      if (!data.session) throw new Error("No session");
      const response = await fetch("/api/billing/status", {
        headers: { Authorization: "Bearer " + data.session.access_token },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Subscription status unavailable");
      return response.json();
    }).then(result => {
      if (!disposed) {
        setPlan(result.plan ?? null);
        setLoading(false);
      }
    }).catch(() => {
      if (!disposed) {
        setFailed(true);
        setLoading(false);
      }
    });
    return () => { disposed = true; };
  }, [user?.uid, userProfile?.organizationId]);

  return {
    plan,
    loading,
    failed,
    blocksStarterBulkExport: BILLING_ENABLED && (loading || failed || plan === "individual_starter"),
  };
}
