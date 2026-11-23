
"use client";
import { Skeleton } from "@/components/ui/skeleton";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/supabase/client";
import { Timestamp, collection, addDoc } from "@/lib/supabase/records";

const KPI_SUGGESTIONS_COLLECTION = "kpiSuggestions";

const suggestIndicatorFormSchema = z.object({
  suggestionText: z.string().min(10, {
    message: "Suggestion must be at least 10 characters.",
  }).max(500, {
    message: "Suggestion must not be longer than 500 characters.",
  }),
});

type SuggestIndicatorFormValues = z.infer<typeof suggestIndicatorFormSchema>;

export function SuggestIndicatorForm() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<SuggestIndicatorFormValues>({
    resolver: zodResolver(suggestIndicatorFormSchema),
    defaultValues: {
      suggestionText: "",
    },
  });

  async function onSubmit(data: SuggestIndicatorFormValues) {
    if (!user) {
      toast({
        title: "Authentication Required",
        description: "You must be signed in to submit a suggestion.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await addDoc(collection(db, KPI_SUGGESTIONS_COLLECTION), {
        userId: user.uid,
        suggestionText: data.suggestionText,
        timestamp: Timestamp.now(),
        status: "New", // Initial status
      });
      toast({
        title: "Suggestion Submitted!",
        description: "Your feedback has been saved.",
      });
      form.reset();
    } catch (error) {
      console.error("Error submitting KPI suggestion:", error);
      toast({
        title: "Submission Failed",
        description: "Could not submit your suggestion. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Dashboard KPI feedback
        </CardTitle>
        <CardDescription>
          Share feedback on the indicators you use to track SHEQ performance.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="suggestionText"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="sr-only">Your Suggestion</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describe the indicator and your feedback"
                      rows={3}
                      {...field}
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (
                <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />
              ) : null}
              Submit Suggestion
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
