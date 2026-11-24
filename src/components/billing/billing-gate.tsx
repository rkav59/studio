"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

type AccessState = "checking" | "active" | "read-only" | "inactive";

export function BillingGate({ children }: { children: React.ReactNode }) {
  const { user, userProfile } = useAuth();
  const [state, setState] = useState<AccessState>("checking");

  useEffect(() => {
    let disposed = false;
    setState("checking");
    if (!user || !userProfile?.organizationId) return;
    getSupabase().auth.getSession().then(async ({ data }) => {
      if (!data.session) throw new Error("No session");
      const response = await fetch("/api/billing/status", {
        headers: { Authorization: "Bearer " + data.session.access_token }, cache: "no-store",
      });
      if (!response.ok) throw new Error("Billing status unavailable");
      return response.json();
    }).then(data => {
      if (!disposed) setState(data.active ? "active" : data.readOnly ? "read-only" : "inactive");
    }).catch(() => { if (!disposed) setState("inactive"); });
    return () => { disposed = true; };
  }, [user?.uid, userProfile?.organizationId]);

  if (state === "active") return <>{children}</>;
  if (state === "read-only") return <>
    <section role="status" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-900">
      <h1 className="font-semibold">Workspace is read-only</h1>
      <p className="mt-1 text-sm text-slate-700">Your subscription has ended. You can review and export workspace records during the 90-day retention period. Subscribe again to restore editing.</p>
      <Button asChild className="mt-3"><Link href="/billing">Manage subscription</Link></Button>
    </section>
    {children}
  </>;
  return <main className="mx-auto flex min-h-[60svh] max-w-xl flex-col items-start justify-center gap-4 p-5">
    <h1 className="text-2xl font-semibold">{state === "checking" ? "Checking subscription" : "Subscription required"}</h1>
    <p className="text-muted-foreground">{state === "checking" ? "Verifying your organisation's access…" : "Choose a SHEiQpro plan to continue to this workspace."}</p>
    {state === "inactive" && <Button asChild><Link href="/billing">View subscription options</Link></Button>}
  </main>;
}
