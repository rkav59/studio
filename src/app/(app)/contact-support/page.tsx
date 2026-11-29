import { PageHeading } from "@/components/ui/page-heading";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Phone } from "lucide-react";

export default function ContactSupportPage() {
  return (
    <div className="space-y-8 max-w-2xl mx-auto">
      <div className="text-center">
        <Phone className="mx-auto h-12 w-12 text-primary mb-3" />
        <PageHeading className="font-headline">Contact Support</PageHeading>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Get in Touch</CardTitle>
          <CardDescription>
            Email us with your question or a description of the issue.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <a href="mailto:sentriq263@gmail.com" className="inline-flex min-h-11 items-center break-all font-semibold text-primary underline underline-offset-4">
            sentriq263@gmail.com
          </a>
          <p className="mt-2 text-sm text-muted-foreground">Our support team aims to respond within 24–48 business hours.</p>
        </CardContent>
      </Card>
    </div>
  );
}

