import { AiStatus } from "@/components/ai-recommendations/ai-status";
import { PageHeading } from "@/components/ui/page-heading";
import { RecommendationGenerator } from "@/components/ai-recommendations/recommendation-generator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkles } from "lucide-react";

import { MimoWorkflowPanel } from "@/components/ai-recommendations/mimo-workflow-panel";

export const metadata = { title: "Ask Mimo | SHEiQpro" };

export default function AiRecommendationsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div className="space-y-2">
        <PageHeading className="flex items-center gap-2">
          <Sparkles className="h-7 w-7 text-primary" aria-hidden="true" /> Ask Mimo
        </PageHeading>
      </div>

      <AiStatus />
      <MimoWorkflowPanel />

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Ask Mimo for an incident report</CardTitle>

        </CardHeader>
        <CardContent>
          <RecommendationGenerator />
        </CardContent>
      </Card>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Mimo’s guidance is advisory, not a substitute for qualified SHEQ judgement, site verification
        or applicable regulations. Remove unnecessary personal or medical information before submitting reports.
      </p>
    </div>
  );
}
