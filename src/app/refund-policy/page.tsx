import { Card, CardContent } from "@/components/ui/card";

export const metadata = {
  title: "Refund Policy | SHEiQpro",
  description: "Refunds, subscription cancellations and billing disputes for SHEiQpro.",
  alternates: { canonical: '/refund-policy' },
};

export default function RefundPolicyPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="text-center">
          <h1 className="text-3xl font-bold tracking-tight">SHEiQpro Refund Policy</h1>
          <p className="mt-2 text-muted-foreground">Last updated: 20 November 2026</p>
        </header>
        <Card><CardContent className="prose prose-sm sm:prose-base dark:prose-invert max-w-none p-6">
          <p>This Refund Policy explains how SHEiQco (“we”, “us”) handles payments, cancellations and refund requests for SHEiQpro subscriptions and other paid digital services. It applies when paid services are offered. Nothing in this policy limits rights you have under applicable consumer protection law.</p>
          <h2>1. Free access and trials</h2>
          <p>No refund is due for free services. Where a trial converts to a paid subscription, the applicable price and renewal terms will be disclosed before a charge is authorised.</p>
          <h2>2. Subscription cancellations</h2>
          <p>You may request cancellation of your subscription at any time through available account billing controls or by contacting us. Cancellation stops future renewals once processed; unless otherwise stated at checkout or required by law, access continues until the end of the already-paid billing period. Cancellation does not automatically refund past charges.</p>
          <h2>3. Refund eligibility</h2>
          <p>Contact us if you believe you were charged twice, charged incorrectly, charged without authorisation, or could not access a paid service because of a verified fault attributable to SHEiQpro. We review requests individually and may provide a full or partial refund where appropriate. Other refund rights provided by applicable law remain unaffected.</p>
          <h2>4. Requests and review</h2>
          <p>Submit your request to <a href="mailto:rapportsango@gmail.com">rapportsango@gmail.com</a> with the organisation name, payment date, amount, transaction reference and reason for the request. Do not send card numbers, passwords or other sensitive payment credentials. We aim to acknowledge requests within five business days; complex cases may require more time.</p>
          <h2>5. Approved refunds</h2>
          <p>Approved refunds will normally be issued through the original payment method, where supported. The time for funds to appear depends on the payment provider and financial institution. We will communicate any alternative arrangements where the original method is unavailable.</p>
          <h2>6. Exceptions and legal rights</h2>
          <p>Fees for a completed service or an already-used subscription period are not ordinarily refundable solely because you change your mind, except where required by law or expressly promised at purchase. We will not deny a refund or other remedy to which you are legally entitled.</p>
          <h2>7. Changes and related terms</h2>
          <p>We may update this policy prospectively by publishing a revised version. For other conditions, see our <a href="/terms-of-service">Terms of Service</a> and <a href="/privacy-policy">Privacy Policy</a>.</p>
          <h2>8. Contact</h2>
          <p>For billing or refund questions, email <a href="mailto:rapportsango@gmail.com">rapportsango@gmail.com</a>.</p>
        </CardContent></Card>
      </div>
    </main>
  );
}
