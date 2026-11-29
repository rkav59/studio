"use client";
import { PageHeading } from "@/components/ui/page-heading";



import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SuggestRootCauseForm } from "@/components/risk-management/suggest-root-cause-form";
import { ArrowLeft, Brain } from "lucide-react";
import { useState } from 'react'; // Added useState

export default function AiRootCauseSuggestionPage() {
  const router = useRouter();
  const [generatedSuggestions, setGeneratedSuggestions] = useState<string | null>(null);

  const handleSuggestionsGenerated = (suggestions: string) => {
    setGeneratedSuggestions(suggestions);
  };

  const handleUseForRiskAssessment = () => {
    if (generatedSuggestions) {
      localStorage.setItem('aiRootCausesForRiskAssessment', generatedSuggestions);
      router.push('/risk-management/assessments/new');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => router.push('/risk-management')} aria-label="Back to Risk Management">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <PageHeading className="flex items-center gap-2">
          AI Root Cause Suggestions
        </PageHeading>
      </div>
      <SuggestRootCauseForm onSuggestionsGenerated={handleSuggestionsGenerated} />

      {generatedSuggestions && (
        <Card className="mt-6">
          <CardContent className="pt-6 flex flex-col sm:flex-row gap-2">
            <Button onClick={handleUseForRiskAssessment} variant="outline" className="w-full sm:w-auto">
              Use Suggestions in New Manual Risk Assessment
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
