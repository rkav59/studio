"use client";

import { MimoWorkflowAssistance } from "@/components/mimo/workflow-assistance";
import { NativeSelect } from "@/components/ui/native-select";
import { useAuth } from "@/contexts/auth-context";
import { useOperationalForm, type OperationalSaveResult } from "@/hooks/use-operational-form";
import { FormDraftNotice } from "@/components/ui/form-draft-notice";
import { FormActions } from "@/components/ui/form-actions";
import { FormDatePicker } from "@/components/ui/form-date-picker";


import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";


import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardDescription as UiCardDescription } from "@/components/ui/card";

import { AlertTriangle, MapPin, User, Type, Rows, ShieldAlert, Briefcase, LinkIcon, Activity, BarChart3 } from "lucide-react";
import type { Incident, Severity } from "@/lib/types";
import { parseISO, isValid, set } from 'date-fns';
import { Separator } from "../ui/separator";
import { severityOptions } from "@/lib/risk-assessment-config"; // Changed import
import { emptySpillResponse, spillPathways, spillResponseSchema, spillStages, validateSpillClosure } from "@/lib/spill-response";

const incidentClassifications = ['First Aid', 'Recordable', 'Lost Time', 'Fatality MVA', 'Non-Fatality MVA', 'Property Damage MVA', 'Environmental', 'Security', 'Other'] as const;
const incidentTypes = ['Incident', 'Near Miss', 'Hazard'] as const;
const incidentStatuses = ['Open', 'Under Investigation', 'Actions Pending', 'Closed'] as const;


const incidentFormSchema = z.object({
  type: z.enum(incidentTypes, { required_error: "Incident type is required." }),
  description: z.string().min(10, "Description must be at least 10 characters.").max(2000),
  location: z.string().min(2, "Location is required.").max(200),
  timestamp: z.date({ required_error: "Date and time of incident are required." }),
  region: z.string().min(2, "Region is required.").max(100),
  reportedBy: z.string().min(2, "Reported by is required.").max(100),
  
  classification: z.enum(incidentClassifications).optional(),
  isRecordable: z.boolean().optional().default(false),
  lostWorkDays: z.coerce.number().min(0).optional(),
  isFatality: z.boolean().optional().default(false),
  
  severityLevel: z.enum(severityOptions.map(s => s.value) as [Severity, ...Severity[]]).optional(), // Use severityOptions for enum
  rootCauseAnalyzed: z.boolean().optional().default(false),
  status: z.enum(incidentStatuses).optional().default('Open'),
  isEnvironmentalSpill: z.boolean(),
  spillResponse: spillResponseSchema,
}).superRefine(validateSpillClosure);

export type IncidentFormValues = z.infer<typeof incidentFormSchema>;

interface IncidentFormProps {
  initialData?: Incident | null;
  onSave: (data: IncidentFormValues) => OperationalSaveResult;
  onCancel: () => void;
  isSubmitting?: boolean;
  recoverDraft?: boolean;
}

export function IncidentForm({ initialData, onSave, onCancel, isSubmitting, recoverDraft }: IncidentFormProps) {
  const { user, userProfile } = useAuth();
  const form = useForm<IncidentFormValues>({
    mode: "onTouched",
    resolver: zodResolver(incidentFormSchema),
    defaultValues: {
      type: initialData?.type || undefined,
      description: initialData?.description || "",
      location: initialData?.location || "",
      timestamp: initialData?.timestamp ? parseISO(initialData.timestamp) : set(new Date(), { seconds: 0, milliseconds: 0 }),
      region: initialData?.region || "",
      reportedBy: initialData ? initialData.reportedBy ?? "" : userProfile?.displayName || user?.displayName || "",
      classification: initialData?.classification || undefined,
      isRecordable: initialData?.isRecordable || false,
      lostWorkDays: initialData?.lostWorkDays || 0,
      isFatality: initialData?.isFatality || false,
      severityLevel: initialData?.severityLevel || undefined,
      rootCauseAnalyzed: initialData?.rootCauseAnalyzed || false,
      status: initialData?.status || 'Open',
      isEnvironmentalSpill: !!initialData?.spillResponse,
      spillResponse: initialData?.spillResponse ?? emptySpillResponse,
    },
  });
  const isEnvironmentalSpill = form.watch("isEnvironmentalSpill");

  const workflow = useOperationalForm(form, recoverDraft ? "incident" : undefined);

  const onSubmit = (data: IncidentFormValues) => {
    return onSave(data);
  };
  


  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col">
      <CardHeader>
        <UiCardDescription>
          {initialData ? "Update the details of this incident/event." : "Fill in the details for the new incident, near miss, or hazard observation."}
        </UiCardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={isSubmitting ? event => event.preventDefault() : workflow.submit(onSubmit)} className="flex-1 flex flex-col min-h-0">
        {recoverDraft && <div className="px-4 pt-4 md:px-6"><FormDraftNotice {...workflow.draft} /></div>}
          <ScrollArea className="flex-1">
            <CardContent className="min-w-0 space-y-6 p-4 sm:p-6">
            
            <h2 className="type-title">Event details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="type" render={({ field }) => (
                    <FormItem><FormLabel required className="flex items-center gap-1"><Type className="h-4 w-4"/>Type of Event</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger ref={field.ref} onBlur={field.onBlur} aria-required="true"><SelectValue placeholder="Select event type" /></SelectTrigger></FormControl>
                        <SelectContent>{incidentTypes.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select><FormMessage /></FormItem>
                )}/>
                 <FormField control={form.control} name="timestamp" render={({ field }) => (
                    <FormItem className="flex flex-col"><FormLabel required>Date & Time of Occurrence</FormLabel><FormDatePicker withTime required controlRef={field.ref} selected={field.value ?? undefined} onSelect={field.onChange} placeholder="Select date & time" /><FormMessage /></FormItem>
                )}/>
            </div>

             <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem><FormLabel required className="flex items-center gap-1"><Rows className="h-4 w-4"/>Description of Event</FormLabel><FormControl><Textarea aria-required="true" placeholder="Provide a detailed description of what happened..." rows={4} {...field} /></FormControl><FormMessage />
                  <MimoWorkflowAssistance workflow="incidents" disabled={isSubmitting || workflow.draft.state === "recoverable"}
                            context={()=>[form.getValues("type"), form.getValues("description")].filter(Boolean).join("\n")}
                            destination={{ label: "incident description", maxLength: 2000, read: ()=>form.getValues("description"),
                              write: value=>form.setValue("description",value,{shouldDirty:true,shouldValidate:true}) }} />
                </FormItem>
            )}/>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel required className="flex items-center gap-1"><MapPin className="h-4 w-4"/>Location</FormLabel><FormControl><Input aria-required="true" placeholder="e.g., Workshop B, Site Road Alpha" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <FormField control={form.control} name="region" render={({ field }) => (
                    <FormItem><FormLabel required>Region/Department</FormLabel><FormControl><Input aria-required="true" placeholder="e.g., North Sector, Operations Dept." {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
            </div>
             <FormField control={form.control} name="reportedBy" render={({ field }) => (
                <FormItem><FormLabel required className="flex items-center gap-1"><User className="h-4 w-4"/>Reported By</FormLabel><FormControl><Input aria-required="true" placeholder="Name of person reporting" {...field} /></FormControl><FormMessage /></FormItem>
            )}/>
            
            <FormField control={form.control} name="isEnvironmentalSpill" render={({ field }) => (
              <FormItem className="flex min-h-11 flex-wrap items-center gap-3 space-y-0 rounded-md border p-3">
                <FormControl><Checkbox checked={field.value} onCheckedChange={checked => field.onChange(checked === true)} /></FormControl>
                <FormLabel className="cursor-pointer">Environmental spill or release</FormLabel>
                {initialData?.spillResponse && !field.value && <FormDescription className="w-full">Saving with this unchecked removes the spill response from the incident.</FormDescription>}
              </FormItem>
            )}/>
            {isEnvironmentalSpill && (
              <section aria-labelledby="spill-response-heading" className="min-w-0 space-y-4 rounded-lg border p-3 sm:p-4">
                <div className="space-y-1">
                  <h2 id="spill-response-heading" className="type-title">Environmental spill response</h2>
                  <p className="text-sm text-muted-foreground">Follow your site spill response plan. Record what is known now and update the incident as the response progresses.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {([
                    ["spillResponse.material", "Material or substance", 160, "Leave blank if unknown"],
                    ["spillResponse.quantity", "Estimated quantity and unit", 80, "e.g. approximately 10 L"],
                  ] as const).map(([name, label, maxLength, placeholder]) => (
                    <FormField key={name} control={form.control} name={name} render={({ field }) => (
                      <FormItem className="min-w-0"><FormLabel>{label}</FormLabel>
                        <FormControl><Input className="h-11 text-base" maxLength={maxLength} placeholder={placeholder} {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}/>
                  ))}
                  {([
                    ["spillResponse.pathway", "Affected pathway", spillPathways],
                    ["spillResponse.stage", "Spill response status", spillStages],
                  ] as const).map(([name, label, options]) => (
                    <FormField key={name} control={form.control} name={name} render={({ field }) => (
                      <FormItem className="min-w-0"><FormLabel>{label}</FormLabel>
                        <FormControl>
                          <NativeSelect {...field}>
                            {Object.entries(options).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                          </NativeSelect>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}/>
                  ))}
                </div>
                {([
                  ["spillResponse.immediateActions", "Immediate actions", "Record isolation, containment and other actions taken.", 2000],
                  ["spillResponse.notifications", "Notifications", "Record who was notified, when, and any reference number.", 1500],
                  ["spillResponse.recovery", "Recovery and follow-up", "Record cleanup, waste handling, verification and any remaining actions.", 2000],
                ] as const).map(([name, label, placeholder, maxLength]) => (
                  <FormField key={name} control={form.control} name={name} render={({ field }) => (
                    <FormItem><FormLabel>{label}</FormLabel>
                      <FormControl><Textarea rows={3} maxLength={maxLength} placeholder={placeholder} className="text-base" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}/>
                ))}
              </section>
            )}
            {initialData && <><Separator className="my-6" />
            <h2 className="type-title">Status &amp; follow-up</h2>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="status" render={({ field }) => (
                    <FormItem><FormLabel className="flex items-center gap-1"><Activity className="h-4 w-4"/>Current Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select current status" /></SelectTrigger></FormControl>
                        <SelectContent>{incidentStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select><FormMessage /></FormItem>
                )}/>
                <FormField control={form.control} name="rootCauseAnalyzed" render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 rounded-md border p-3 h-full justify-between"><FormLabel>Root Cause Analysis Done?</FormLabel><FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                )}/>
            </div>

            </>}
            {!initialData && <p className="rounded-lg border p-4">This report will await officer classification. Describe what happened; a reporting framework decision is not required.</p>}
            </CardContent>
          </ScrollArea>
          <FormActions disabled={workflow.draft.state === "recoverable"} onCancel={() => workflow.guardCancel(onCancel)} submitLabel={initialData ? "Save incident" : "Log Incident"} loading={isSubmitting} cancelDisabled={isSubmitting} />
        </form>
      </Form>
    </Card>
  );
}


