"use client";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";
import { BackButton } from "@/components/ui/back-button";


import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { checkoutReturnNotice } from "@/lib/billing/trial-checkout";
import { nextPayment } from "@/lib/billing/next-payment";
import { checkoutAction } from "@/lib/audit-workflows";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

type PlanId = "individual_starter" | "individual_professional" | "organization";
type PlanQuote = {
  token: string; planId: PlanId; interval: "monthly" | "annual"; quantity: number;
  amount: number; currency: string; recurring: number; recurringCurrency: string;
  nextBillingDate: string | null; credit: number; creditCurrency: string; discountChanged: boolean; trialEnds: boolean;
};
const money = (amount: number, currency: string) => {
  const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency });
  return formatter.format(amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
};
type BillingStatus = {
  canManageBilling?: boolean;
  active: boolean;
  readOnly: boolean;
  status: string;
  plan: string | null;
  interval: "monthly" | "annual" | null;
  seatCount: number | null;
  currentPeriodEnd: string | null;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  retainUntil: string | null;
  trialAvailable: boolean;
  trialCheckoutPending?: boolean;
};

const fmtDate = (value: string | null) => value
  ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(value))
  : "Not available";

export default function BillingPage() {
  const { user, userProfile, isAuthenticating } = useAuth();
  const queryClient = useQueryClient();
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");
  const [busy, setBusy] = useState(false);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [quote, setQuote] = useState<PlanQuote | null>(null);
  const [notice, setNotice] = useState("");

  async function requestWithAuth(path: string, body?: unknown) {
    const { data } = await getSupabase().auth.getSession();
    if (!data.session) throw new Error("Sign in to manage your subscription.");
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Billing request failed.");
    return result;
  }

  async function refresh() {
    setLoading(true);
    setError("");
    setBilling(null);
    try {
      const result = await requestWithAuth("/api/billing/status");
      setBilling(result);
      if (user?.uid && userProfile?.organizationId) queryClient.setQueryData(["billing-status", user.uid, userProfile.organizationId], result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isAuthenticating) void refresh();
  }, [isAuthenticating, user?.uid, userProfile?.organizationId]);

  useEffect(() => {
    setNotice(checkoutReturnNotice(window.location.search));
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setBusy(false);
      setActiveAction(null);
      void refresh();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [user?.uid, userProfile?.organizationId]);

  async function startCheckout(planId: "individual_starter" | "individual_professional" | "organization") {
    if (busy) return;
    setActiveAction(planId);
    setBusy(true);
    setError("");
    try {
      const result = await requestWithAuth("/api/billing/checkout", { planId, interval });
      window.location.assign(result.checkoutUrl);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      setActiveAction(null);
    }
  }

  async function reviewPlan(planId: PlanId) {
    if (busy) return;
    setBusy(true); setActiveAction(planId); setError(""); setNotice("");
    try { setQuote(await requestWithAuth("/api/billing/change-plan", { action: "preview", planId, interval })); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); setActiveAction(null); }
  }

  async function confirmPlan() {
    if (busy || !quote) return;
    setBusy(true); setActiveAction("change"); setError("");
    try {
      const result = await requestWithAuth("/api/billing/change-plan", { action: "confirm", token: quote.token });
      setQuote(null); setNotice(result.message);
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["billing-status"] });
    } catch (e) { setQuote(null); setError((e as Error).message); }
    finally { setBusy(false); setActiveAction(null); }
  }

  async function openPortal() {
    if (busy) return;
    setActiveAction("portal");
    setBusy(true);
    setError("");
    try {
      const result = await requestWithAuth("/api/billing/portal", {});
      window.location.assign(result.url);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      setActiveAction(null);
    }
  }

  const annual = interval === "annual";
  const billingAvailable = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
  const upcomingPayment = nextPayment(billing, billingAvailable);
  const eligibilityKnown = !loading && !!billing && typeof billing.trialAvailable === "boolean";
  const checkoutDisabled = busy || !billingAvailable || !eligibilityKnown || billing?.canManageBilling !== true;
  const checkoutLabel = checkoutAction({loading,enabled:billingAvailable,trialAvailable:billing?.trialAvailable}).label;
  const price = (monthly: number, perSeat = false) => annual
    ? `$${(monthly * 12 * 0.85).toFixed(2)}${perSeat ? " / seat" : ""} / year`
    : `$${monthly.toFixed(2)}${perSeat ? " / seat" : ""} / month`;
  const planName = (id: string | null) => id === "individual_starter" ? "Starter" : id === "individual_professional" ? "Professional" : id === "organization" ? "Business" : id === "developer_organization" ? "Developer workspace" : "Workspace";

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6 p-4 sm:p-6">
      <BackButton href="/workspace" label="Back to workspace" />
      <header className="space-y-2">
        <PageHeading>Plans for safer, smarter work</PageHeading>
        <p className="max-w-3xl text-muted-foreground">Choose a plan and billing period. Eligible new customers receive one 30-day trial per person or organisation.</p>
      </header>

      <ModuleSections title="Billing sections" groups={[
        { title: "Subscription", links: [
          { href: "#next-billing-date", label: "Next billing date", hidden: loading },
          { href: "#billing-plans", label: "Subscription plans" },
        ] },
        { title: "Payment terms", links: [
          { href: "#billing-terms", label: "Trial, payment and cancellation" },
        ] },
      ]} />

      {!loading && !billingAvailable && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">Subscription checkout is not enabled yet. Your current workspace access is unchanged.</p>}

      {loading ? (
        <section aria-label="Loading subscription details" className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-9 w-56 rounded-lg" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </section>
      ) : billing?.status === "developer_organization" ? (
        <section className="min-w-0 border-t border-border pt-5">
          <h2 className="type-title">Developer workspace access</h2>
          <p className="mt-1 text-muted-foreground">This verified developer organisation is exempt from subscription billing.</p>
        </section>
      ) : billing && billing.status !== "billing_setup" && (billing.active || billing.readOnly) ? (
        <section className="min-w-0 border-t border-border pt-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <h2 className="type-title">Current subscription</h2>
              <p className="mt-1 text-muted-foreground tabular-nums">{planName(billing.plan)} · {billing.interval ?? "monthly"}{billing.plan === "organization" ? ` · ${billing.seatCount ?? 2} seats` : " · 1 user"}</p>
              {billing.cancelAtPeriodEnd && <p className="mt-2 text-sm text-[var(--status-warning-ink)] tabular-nums">Cancellation is scheduled for {fmtDate(billing.currentPeriodEnd)}.</p>}
              {billing.readOnly && <p className="mt-2 text-sm text-[var(--status-warning-ink)] tabular-nums">Read-only access ends {fmtDate(billing.retainUntil)}. Export records before then.</p>}
            </div>
            <Button type="button" variant="outline" onClick={() => void openPortal()} loading={busy && activeAction === "portal"} disabled={busy || !billingAvailable || billing?.canManageBilling !== true}>
              Manage subscription
            </Button>
          </div>
        </section>
      ) : (
        <section className="min-w-0 border-t border-border pt-4 text-sm text-muted-foreground">
          {billing ? "No subscription is active for this workspace. Choose a plan below." : "Subscription eligibility could not be confirmed."}
          {!billing && <Button variant="outline" onClick={() => void refresh()} className="mt-3">Retry eligibility check</Button>}
        </section>
      )}

      {!loading && <section aria-labelledby="next-billing-date" className="min-w-0 border-t border-border pt-5"><h2 id="next-billing-date" className="text-xl font-semibold">Next billing date</h2>{upcomingPayment.date && <p className="mt-2 text-lg font-semibold tabular-nums"><time dateTime={upcomingPayment.date}>{fmtDate(upcomingPayment.date)}</time></p>}<p className="mt-1 text-muted-foreground">{upcomingPayment.detail}</p></section>}

      <div id="billing-plans" className="flex scroll-mt-24 flex-wrap items-center gap-2 border-t border-border pt-4" role="group" aria-label="Billing interval">
        <span className="mr-2 text-sm font-medium text-muted-foreground">Billing period</span>
        <Button type="button" variant="ghost" className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={() => setInterval("monthly")} aria-pressed={!annual}>Monthly</Button>
        <Button type="button" variant="ghost" className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={() => setInterval("annual")} aria-pressed={annual}>Annual · save 15%</Button>
      </div>

      {billingAvailable && billing?.trialCheckoutPending && !billing.active && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">Your trial checkout is unfinished or awaiting confirmation. An unfinished checkout has not used your 30-day trial. Select the same plan and billing period to continue setup.</p>}

      {billingAvailable && billing?.trialAvailable === false && !billing.active && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">This person or organisation has already used its free trial. Your selected plan will be charged when checkout completes; review the first charge amount before confirming.</p>}

      {notice && <div role="status" className="app-card rounded-xl bg-card p-4"><p>{notice}</p><Button className="mt-3" variant="outline" disabled={loading || busy} onClick={() => void refresh()}>Refresh subscription</Button></div>}
      {billing && billing.status !== "developer_organization" && billing.canManageBilling === false && <p className="text-sm text-muted-foreground">An organisation administrator can change this workspace’s subscription.</p>}
      {billing?.active && billing.status !== "developer_organization" && <p className="text-sm text-muted-foreground">Switch plans at any time. Review prorated charges, credits and renewal details before confirming. Business has a two-seat billing minimum. Starter and Professional require one active workspace user.</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Subscription plans">
        <article className="app-card flex min-w-0 flex-col rounded-[var(--radius)] bg-card p-5 sm:p-6">
          <div><h2 className="type-title">Starter</h2><p className="mt-1 text-sm text-muted-foreground">Core SHE management for one seat.</p></div>
          <p className="my-4 text-xl font-bold text-foreground tabular-nums">{price(9)}</p>
          {annual && <p className="-mt-2 mb-4 text-sm text-muted-foreground tabular-nums">$7.65 per month equivalent, billed annually</p>}
          <ul className="mb-6 flex-1 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>One user with online web access</li>
            <li>Personal dashboard, KPIs and global record search</li>
            <li>Risk register, hazards, assessments, incident and near-miss reporting</li>
            <li>SHEQ audits, inspections and checklist templates</li>
            <li>Training, PPE, contractor safety and permit records</li>
            <li>Asset maintenance, emergency preparedness and environmental monitoring</li>
            <li>SHE meetings, programmes, actions and in-app reminders</li>
            <li>Standard reports and 250 MB document storage</li>
            <li>AI, OCR, integrations/API, advanced custom reports, bulk exports and offline mobile are not included</li>
          </ul>         {billing?.active ? <Button variant="outline" disabled={(billing.plan === "individual_starter" && billing.interval === interval) || busy || billing.canManageBilling !== true || billing.status === "developer_organization"} onClick={() => void reviewPlan("individual_starter")} loading={busy && activeAction === "individual_starter"}>{billing.plan === "individual_starter" && billing.interval === interval ? "Current plan" : "Switch to Starter"}</Button> : <Button onClick={() => void startCheckout("individual_starter")} disabled={checkoutDisabled} loading={busy && activeAction === "individual_starter"}>{checkoutLabel}</Button>}
        </article>

        <article className="app-card flex min-w-0 flex-col rounded-[var(--radius)] bg-card p-5 sm:p-6">
          <div><h2 className="type-title">Professional</h2><p className="mt-1 text-sm text-muted-foreground">All SHEiQpro features for one seat.</p></div>
          <p className="my-4 text-xl font-bold text-foreground tabular-nums">{price(19)}</p>
          {annual && <p className="-mt-2 mb-4 text-sm text-muted-foreground tabular-nums">$16.15 per month equivalent, billed annually</p>}
          <ul className="mb-6 flex-1 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>One user with online web access</li>
            <li>Everything in Starter: dashboard, risk, incident, audit, training, PPE, contractor and operational modules</li>
            <li>Ask Mimo, document AI and OCR processing where configured</li>
            <li>Advanced and custom reporting with bulk exports</li>
            <li>Starter's 250 MB document storage cap does not apply</li>
            <li>Available integrations and API features</li>
            <li>Personal settings, Quick Access, guide mode and notifications</li>
          </ul>         {billing?.active ? <Button variant="outline" disabled={(billing.plan === "individual_professional" && billing.interval === interval) || busy || billing.canManageBilling !== true || billing.status === "developer_organization"} onClick={() => void reviewPlan("individual_professional")} loading={busy && activeAction === "individual_professional"}>{billing.plan === "individual_professional" && billing.interval === interval ? "Current plan" : "Switch to Professional"}</Button> : <Button onClick={() => void startCheckout("individual_professional")} disabled={checkoutDisabled} loading={busy && activeAction === "individual_professional"}>{checkoutLabel}</Button>}
        </article>

        <article className="app-card flex min-w-0 flex-col rounded-[var(--radius)] bg-card p-5 sm:p-6">
          <div><h2 className="type-title">Business</h2><p className="mt-1 text-sm text-muted-foreground">Full functionality for teams of two or more.</p></div>
          <p className="my-4 text-xl font-bold text-foreground tabular-nums">{price(29, true)}</p><p className="mb-4 text-sm font-semibold text-muted-foreground tabular-nums">Two-seat minimum: {annual ? "$591.60 / year ($49.30 / month equivalent)" : "$58.00 / month"}</p>
          {annual && <p className="-mt-2 mb-4 text-sm text-muted-foreground tabular-nums">$24.65 per seat/month equivalent, billed annually</p>}
          <ul className="mb-6 flex-1 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Billed per active seat, with a two-seat minimum</li>
            <li>Everything in Professional for every seat, including AI, OCR and advanced reports</li>
            <li>Shared organisation workspace with role-based access and user management</li>
            <li>Organisation branding, team presence and collaborative records</li>
            <li>Mobile app access and offline capabilities for every seat</li>
            <li>Available integrations/API and bulk exports</li>
            <li>Individual settings, Quick Access and notifications for each user</li>
          </ul>         {billing?.active ? <Button variant="outline" disabled={(billing.plan === "organization" && billing.interval === interval) || busy || billing.canManageBilling !== true || billing.status === "developer_organization"} onClick={() => void reviewPlan("organization")} loading={busy && activeAction === "organization"}>{billing.plan === "organization" && billing.interval === interval ? "Current plan" : "Switch to Business"}</Button> : <Button onClick={() => void startCheckout("organization")} disabled={checkoutDisabled} loading={busy && activeAction === "organization"}>{checkoutLabel}</Button>}
        </article>
      </section>

      <section id="billing-terms" className="scroll-mt-24 space-y-2 border-t border-border pt-4 text-sm leading-6 text-muted-foreground">
        <h2 className="type-title text-foreground">Trial, payment and cancellation</h2>
        <p className="mt-1">Checkout collects payment details to start the subscription. You will not be charged during the 30-day trial. At trial end, the selected subscription renews automatically at the displayed rate, plus any applicable taxes. Checkout shows the exact first charge date and amount before you confirm. Cancel at any time from Manage or cancel; cancel before the trial ends to avoid the first charge.</p>
        <p className="mt-2">A free trial is limited to one per person and one per organisation. After cancellation or non-renewal, workspace data remains read-only for 90 days for review and export, then operational records and files are scheduled for deletion. Backups may persist for up to 30 additional days. Organisations remain responsible for retaining SHE records required by their applicable laws.</p>
      </section>

      <Dialog open={!!quote} onOpenChange={(open) => { if (!open && !busy) setQuote(null); }}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }} onPointerDownOutside={(e) => { if (busy) e.preventDefault(); }}>
          <DialogHeader><DialogTitle>Review plan change</DialogTitle><DialogDescription>Confirm the new plan and the payment provider’s price before continuing.</DialogDescription></DialogHeader>
          {quote && <div className="space-y-3 text-sm">
            <p className="text-base font-medium">{planName(quote.planId)} · {quote.interval} · {quote.quantity} {quote.quantity === 1 ? "seat" : "seats"}</p>
            <dl className="divide-y divide-border border-y border-border tabular-nums">
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"><dt className="text-muted-foreground">Charge now, including tax</dt><dd className="font-semibold">{money(Math.max(0, quote.amount), quote.currency)}</dd></div>
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"><dt className="text-muted-foreground">Recurring total before tax</dt><dd>{money(quote.recurring, quote.recurringCurrency)} / {quote.interval === "annual" ? "year" : "month"}</dd></div>
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"><dt className="text-muted-foreground">Next billing date</dt><dd>{fmtDate(quote.nextBillingDate)}</dd></div>
              {!!quote.credit && <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"><dt className="text-muted-foreground">Credit balance adjustment</dt><dd>{money(quote.credit, quote.creditCurrency)}</dd></div>}
            </dl>
            <p>Changes take effect once the provider confirms them. Any charge uses your subscription’s saved payment method. Credits apply according to the provider’s billing rules.</p>
            {quote.discountChanged && <p className="font-medium">Your discount changes with this product. Review the charge and recurring total above before confirming.</p>}
            {quote.trialEnds && <p className="font-medium">This change ends your current trial. The amount above is due now. Plan changes do not start another free trial.</p>}
            {quote.planId === "individual_starter" && <p>Starter does not include Ask Mimo, OCR, integrations or advanced reports.</p>}
            <p className="text-muted-foreground">This price review expires after five minutes. If pricing or workspace membership changes, you will be asked to review it again.</p>
          </div>}
          <DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={() => setQuote(null)}>Cancel</Button><Button disabled={busy || !quote} loading={busy && activeAction === "change"} onClick={() => void confirmPlan()}>Confirm plan change</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

