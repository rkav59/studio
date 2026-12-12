"use client";
import Link from "next/link";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { useBillingStatus } from "@/lib/billing/use-billing-status";
import { resolveBillingGateState } from "@/lib/billing/billing-gate-state";
import { Button } from "@/components/ui/button";

export function BillingGate({ children }: { children: React.ReactNode }) {
  const { data, isPending, isError, refetch } = useBillingStatus();
  const state = resolveBillingGateState(data, isPending, isError);

  if (state === "loading") return <div className="flex min-h-[60svh] items-center justify-center p-5"><PageLoadingSkeleton label="Loading workspace" /></div>;
  if (state === "unavailable") return <main className="mx-auto flex min-h-[60svh] max-w-xl flex-col items-start justify-center gap-4 p-5">
    <h1 className="text-2xl font-semibold">Workspace temporarily unavailable</h1>
    <p className="text-muted-foreground">We could not verify workspace access. Your saved records remain unchanged.</p>
    <Button onClick={() => void refetch()}>Retry</Button>
  </main>;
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
    <h1 className="text-2xl font-semibold">Subscription required</h1>
    <p className="text-muted-foreground">Choose a SHEiQpro plan to continue to this workspace.</p>
    <Button asChild><Link href="/billing">View subscription options</Link></Button>
  </main>;
}
