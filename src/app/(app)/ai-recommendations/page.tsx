import { AiStatus } from "@/components/ai-recommendations/ai-status";
import { PageHeading } from "@/components/ui/page-heading";
import { RecommendationGenerator } from "@/components/ai-recommendations/recommendation-generator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SectionLinks } from "@/components/ui/module-sections";

import { MimoWorkflowPanel } from "@/components/ai-recommendations/mimo-workflow-panel";

export const metadata = { title: "Ask Mimo | SHEiQpro" };

export default function AiRecommendationsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex min-w-0 flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <PageHeading>Ask Mimo</PageHeading>
        <Button asChild className="w-full sm:w-auto"><Link href="/mimo">Open Mimo chat</Link></Button>
      </header>

      <nav aria-label="Ask Mimo sections" className="border-y border-border py-2">
        <SectionLinks links={[
          { label: "AI workflows", href: "#mimo-workflows" },
          { label: "Incident report", href: "#incident-report" },
        ]} />
      </nav>

      <AiStatus />
      <MimoWorkflowPanel />

      <Card id="incident-report" className="scroll-mt-24">
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>Ask Mimo for an incident report</CardTitle>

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
