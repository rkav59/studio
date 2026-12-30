
"use client";
import { useAuth } from "@/contexts/auth-context";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { generateMimoIncidentReport } from "@/lib/supabase/mimo-reports";
import { mimoReportPath, type MimoIncidentReport } from "@/lib/investigations/mimo-report";
import { MimoIncidentReportPreview, MimoReportDownloads } from "@/components/risk-management/mimo-incident-report";
import { Skeleton } from "@/components/ui/skeleton";

import { AiFieldUpload, useAiUploads } from './ai-field-upload';

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useEffect, useRef, useState } from "react";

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

import { Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";


const recommendationFormSchema = z.object({
  incidentDetails: z.string().min(20, {
    message: "Incident details must be at least 20 characters.",
  }).max(5000, { message: "Incident details must be less than 5000 characters."}),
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
  const [report, setReport] = useState<MimoIncidentReport | null>(null);
  const [reportError, setReportError] = useState("");
  const generation=useRef(0);
  const queryClient=useQueryClient();
  useEffect(()=>{generation.current++;setReport(null);setReportError("");setIsLoading(false);return()=>{generation.current++;};},[userProfile?.id,userProfile?.organizationId]);
  const form = useForm<RecommendationFormValues>({
    resolver: zodResolver(recommendationFormSchema),
    defaultValues: {
      incidentDetails: "",
      siteLocation: "",
    },
  });

  async function onSubmit(data: RecommendationFormValues) {
    if (isReading || isLoading || isLoadingProfile || !userProfile) return;
    const request=++generation.current;
    setIsLoading(true);setReportError("");setReport(null);
    try {
      const saved = await generateMimoIncidentReport(data);
      if(request!==generation.current)return;
      setReport(saved);
      await queryClient.invalidateQueries({queryKey:["mimo-reports"]});
      toast({title:"Incident report saved",description:"Mimo’s draft analysis has been submitted to Investigations."});
    } catch (error) {
      if(request!==generation.current)return;
      const message=error instanceof Error?error.message:"The report could not be created.";
      setReportError(message+" Check Investigations before retrying; a completed report may already be saved.");
    } finally {
      if(request===generation.current)setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form aria-label="Mimo incident report" onSubmit={form.handleSubmit(onSubmit)} className="min-w-0 space-y-5">
          <FormField
            control={form.control}
            name="incidentDetails"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Incident details</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Describe what happened, when and where it happened, the sequence of events, and any supporting evidence."
                    rows={5}
                    {...field}
                  />
                </FormControl>
                <FormDescription>
                  Provide the facts or attach an existing incident report. Mimo will analyse the evidence and prepare a downloadable draft report, saved online in Investigations.
                </FormDescription>
                <FormMessage />
              <AiFieldUpload name="incidentDetails" label="incident details" maxCharacters={5000} disabled={isLoading || isReading} onBusyChange={onUploadBusyChange} />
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
            Generate incident report
          </Button>
          {isLoading && <div className="max-w-lg space-y-2" role="status" aria-label="Mimo is analysing the incident and saving a report to Investigations">
            <Skeleton className="h-4 w-64" aria-hidden="true" />
            <Skeleton className="h-2 w-full" aria-hidden="true" />
          </div>}
        </form>
      </Form>

      {reportError&&<p role="alert" className="break-words text-destructive">{reportError} <Link href="/risk-management/investigations?view=mimo" className="underline">Open saved reports</Link></p>}
      {report && report.created_by===userProfile?.id && report.organization_id===userProfile?.organizationId && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3"><Link className="ui-text-link" href={mimoReportPath(report.id)}>Open report in Investigations</Link></div>
          <MimoReportDownloads report={report}/>
          <MimoIncidentReportPreview report={report}/>
        </div>
      )}
    </div>
  );
}
