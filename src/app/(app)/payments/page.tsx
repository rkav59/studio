"use client";
import { PageHeading } from "@/components/ui/page-heading";



import { CreditCard } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function PaymentsPage() {
  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div className="text-center">
        <CreditCard className="mx-auto h-12 w-12 text-muted-foreground mb-3" />
        <PageHeading className="font-headline">Billing & Payments</PageHeading>
      </div>
      
       <Card className="max-w-md mx-auto">
          <CardContent className="pt-4 sm:pt-6">
              <p className="text-muted-foreground">
                SHEiQpro is free to use. Your account and role determine which workspace features you can access.
              </p>
          </CardContent>
      </Card>

    </div>
  );
}
