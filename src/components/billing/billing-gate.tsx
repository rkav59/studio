"use client";
import Link from "next/link";
import { useBillingStatus } from "@/lib/billing/use-billing-status";
import { Button } from "@/components/ui/button";

export function BillingGate({ children }: { children: React.ReactNode }) {
  const { data, isPending, isError, refetch } = useBillingStatus();
  if (isPending) return <div className="min-h-[60svh] p-5" role="status" aria-label="Loading workspace"><div className="skeleton-shimmer h-32 rounded-xl" /></div>;
  if (isError) return <main className="mx-auto flex min-h-[60svh] max-w-xl flex-col items-start justify-center gap-4 p-5">
    <h1 className="text-2xl font-semibold">Workspace temporarily unavailable</h1>
    <Button onClick={() => void refetch()}>Retry</Button>
  </main>;
  if (data?.active) return <>{children}</>;
  if (data?.readOnly) return <>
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
