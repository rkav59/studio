
"use client";
import { isDraftCancellation } from "@/ai/cancellation";
import { Skeleton } from "@/components/ui/skeleton";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Lightbulb } from "lucide-react";
import { identifyHazards, type IdentifyHazardsInput, type IdentifyHazardsOutput } from "@/ai/client";
import { useToast } from "@/hooks/use-toast";

interface HazardIdentificationFormProps {
  onSuggestionsGenerated: (suggestions: string) => void;
}

export function HazardIdentificationForm({ onSuggestionsGenerated }: HazardIdentificationFormProps) {
    const [activityDescription, setActivityDescription] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [generatedSuggestions, setGeneratedSuggestions] = useState<string | null>(null);
    const { toast } = useToast();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activityDescription.trim()) {
            toast({ title: "Input Required", description: "Please describe the activity or area.", variant: "destructive" });
            return;
        }
        setIsLoading(true);
        setGeneratedSuggestions(null); 
        onSuggestionsGenerated(""); // Clear previous suggestions in parent

        try {
            const input: IdentifyHazardsInput = { activityDescription };
            const result: IdentifyHazardsOutput = await identifyHazards(input);
            setGeneratedSuggestions(result.identifiedHazards);
            onSuggestionsGenerated(result.identifiedHazards); // Pass to parent
            toast({ title: "Suggestions Generated", description: "Review the potential hazards listed below." });
        } catch (error) {
      if (isDraftCancellation(error)) return;
            console.error("Failed to fetch hazard suggestions:", error);
            setGeneratedSuggestions("Failed to generate suggestions. Please try again later.");
            onSuggestionsGenerated(""); // Clear on error
            toast({ title: "Error", description: "Could not generate hazard suggestions.", variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Card className="shadow-card">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-6 w-6 text-orange-500"/>AI-Powered Hazard Identification</CardTitle>
                <CardDescription>Describe the activity or area to identify potential hazards.</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <Textarea
                        placeholder="Describe the work activity or area..."
                        value={activityDescription}
                        onChange={(e) => setActivityDescription(e.target.value)}
                        rows={3}
                        disabled={isLoading}
                    />
                    <Button type="submit" disabled={isLoading} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
                        {isLoading ? (
                            <>
                                <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />
                                Generating Suggestions...
                            </>
                        ) : (
                            <>
                                <Lightbulb className="mr-2 h-4 w-4" />
                                Get Hazard Suggestions
                            </>
                        )}
                    </Button>
                </form>
                {generatedSuggestions && (
                    <div className="mt-6">
                        <h3 className="text-md font-semibold mb-2">Potential Hazards Identified by AI:</h3>
                        <pre className="whitespace-pre-wrap text-sm text-muted-foreground p-3 bg-secondary/50 rounded-md">
                            {generatedSuggestions}
                        </pre>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

