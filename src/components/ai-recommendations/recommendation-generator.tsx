
"use client";
import { useAuth } from "@/contexts/auth-context";
import Link from "next/link";
import { isDraftCancellation } from "@/ai/cancellation";
import { Skeleton } from "@/components/ui/skeleton";

import { AiFieldUpload, useAiUploads } from './ai-field-upload';

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { generateSafetyRecommendation, type SafetyRecommendationInput, type SafetyRecommendationOutput } from "@/ai/client";

const recommendationFormSchema = z.object({
  inspectionData: z.string().min(20, {
    message: "Inspection data summary must be at least 20 characters.",
  }).max(5000, { message: "Inspection data summary must be less than 5000 characters."}),
  siteLocation: z.string().min(2, {
    message: "Site/Location must be at least 2 characters.",
  }).max(100, { message: "Site/Location must be less than 100 characters."}),
});

type RecommendationFormValues = z.infer<typeof recommendationFormSchema>;

export function RecommendationGenerator() {
  const { toast } = useToast();
  const { userProfile, isLoadingProfile } = useAuth();
  const country = userProfile?.country?.trim() || "";
  const {uploading: isReading,onUploadBusyChange}=useAiUploads();
  const [isLoading, setIsLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<string | null>(null);
  const form = useForm<RecommendationFormValues>({
    resolver: zodResolver(recommendationFormSchema),
    defaultValues: {
      inspectionData: "",
      siteLocation: "",
    },
  });

  async function onSubmit(data: RecommendationFormValues) {
    if (isReading || isLoading || isLoadingProfile || !userProfile) return;
    setIsLoading(true);
    setRecommendations(null);
    try {
      const input: SafetyRecommendationInput = {
        inspectionData: data.inspectionData,
        country: country || "Not specified",
        siteLocation: data.siteLocation,
      };
      const result: SafetyRecommendationOutput = await generateSafetyRecommendation(input);
      setRecommendations(result.recommendations);
      toast({
        title: "Recommendations Generated",
        description: "AI has provided safety recommendations based on your input.",
      });
    } catch (error) {
      if (isDraftCancellation(error)) return;
      console.error("Error generating recommendations:", error);
      toast({
        title: "Error",
        description: "Failed to generate recommendations. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <FormField
            control={form.control}
            name="inspectionData"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Inspection findings</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Summarize key findings from recent inspections (e.g., common non-conformities, areas needing improvement)."
                    rows={5}
                    {...field}
                  />
                </FormControl>
                <FormDescription>
                  Highlight significant observations from safety inspections.
                </FormDescription>
                <FormMessage />
              <AiFieldUpload name="inspectionData" label="inspection data" maxCharacters={5000} disabled={isLoading || isReading} onBusyChange={onUploadBusyChange} />
</FormItem>
            )}
          />

          <div className="space-y-3">
            
            <FormField
              control={form.control}
              name="siteLocation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Site/Location</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Manufacturing Plant X, North Sector Mine" {...field} />
                  </FormControl>
                  <FormDescription>
                    Provide the specific site or operational location.
                  </FormDescription>
                  <FormMessage />
</FormItem>
              )}
            />
          </div>
          
          <p className="text-sm text-muted-foreground">{country ? `Country: ${country} · from your profile.` : <>No country is set in your profile. Recommendations will use general guidance. <Link href="/user-profile" className="text-primary underline">Update profile</Link></>}</p>
          <Button type="submit" disabled={isLoading || isReading || isLoadingProfile || !userProfile} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            {isLoading ? (
              <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            Generate safety recommendations
          </Button>
          {isLoading && <div className="max-w-lg space-y-2" role="status" aria-label="Reviewing your safety data and preparing recommendations">
            <Skeleton className="h-4 w-64" aria-hidden="true" />
            <Skeleton className="h-2 w-full" aria-hidden="true" />
          </div>}
        </form>
      </Form>

      {recommendations && (
        <Card className="mt-8 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-primary" />
              AI-Powered Safety Recommendations
            </CardTitle>
            <CardDescription>
              Based on the provided data, here are some suggested safety improvements for {form.getValues("siteLocation")} {country ? `in ${country}` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap rounded-md bg-muted/30 p-4 text-sm leading-relaxed">
              {recommendations}
            </pre>
          </CardContent>
          <CardFooter>
            <p className="text-xs text-muted-foreground">
              Note: These recommendations are AI-generated and should be reviewed by a qualified safety professional before implementation.
            </p>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
