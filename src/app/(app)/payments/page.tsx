import Link from "next/link";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

export default function PaymentsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeading>Billing &amp; Payments</PageHeading>
      <section aria-labelledby="billing-and-access" className="space-y-3 border-y border-border py-4">
        <h2 id="billing-and-access" className="type-title">Workspace billing</h2>
        <p className="text-muted-foreground">
          {BILLING_ENABLED
            ? "View your workspace’s subscription, available plans and next billing date."
            : "SHEiQpro is free to use. Your account and role determine which workspace features you can access."}
        </p>
        <Button asChild variant="outline"><Link href="/billing">Open billing</Link></Button>
      </section>
    </div>
  );
}
