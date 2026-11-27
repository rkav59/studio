
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardDescription as UiCardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CalendarIcon, Save, XCircle, AlertTriangle, MapPin, User, Type, Rows, ShieldAlert, Briefcase, LinkIcon, Activity, BarChart3 } from "lucide-react";
import type { Incident, Severity } from "@/lib/types";
import { format, parseISO, isValid, set } from 'date-fns';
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
  onSave: (data: IncidentFormValues) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

export function IncidentForm({ initialData, onSave, onCancel, isSubmitting }: IncidentFormProps) {
  const form = useForm<IncidentFormValues>({
    resolver: zodResolver(incidentFormSchema),
    defaultValues: {
      type: initialData?.type || undefined,
      description: initialData?.description || "",
      location: initialData?.location || "",
      timestamp: initialData?.timestamp ? parseISO(initialData.timestamp) : set(new Date(), { seconds: 0, milliseconds: 0 }),
      region: initialData?.region || "",
      reportedBy: initialData?.reportedBy || "",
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

  const onSubmit = (data: IncidentFormValues) => {
    onSave(data);
  };
  
  const DateTimePicker = ({ field, label }: { field: any, label: string }) => (
    <Popover>
      <PopoverTrigger asChild>
        <FormControl>
          <Button variant="outline" className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}>
            {field.value ? format(field.value, "PPP HH:mm") : <span>{label}</span>}
            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
          </Button>
        </FormControl>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={field.value ?? undefined} onSelect={field.onChange} initialFocus />
        <div className="p-3 border-t border-border">
          <FormLabel className="text-sm">Time</FormLabel>
          <Input
            type="time"
            className="mt-1"
            defaultValue={field.value ? format(field.value, "HH:mm") : ""}
            onChange={(e) => {
              const time = e.target.value;
              const [hours, minutes] = time.split(':').map(Number);
              const newDate = field.value ? new Date(field.value) : new Date();
              newDate.setHours(hours, minutes, 0, 0);
              field.onChange(newDate);
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );

  return (
    <Card className="flex-1 flex flex-col min-h-0 shadow-card">
      <CardHeader>
        <UiCardDescription>
          {initialData ? "Update the details of this incident/event." : "Fill in the details for the new incident, near miss, or hazard observation."}
        </UiCardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex-1 flex flex-col min-h-0">
          <ScrollArea className="flex-1">
            <CardContent className="space-y-6 p-4 md:p-6">
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="type" render={({ field }) => (
                    <FormItem><FormLabel className="flex items-center gap-1"><Type className="h-4 w-4"/>Type of Event</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select event type" /></SelectTrigger></FormControl>
                        <SelectContent>{incidentTypes.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select><FormMessage /></FormItem>
                )}/>
                 <FormField control={form.control} name="timestamp" render={({ field }) => (
                    <FormItem className="flex flex-col"><FormLabel>Date & Time of Occurrence</FormLabel><DateTimePicker field={field} label="Select date & time" /><FormMessage /></FormItem>
                )}/>
            </div>

             <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem><FormLabel className="flex items-center gap-1"><Rows className="h-4 w-4"/>Description of Event</FormLabel><FormControl><Textarea placeholder="Provide a detailed description of what happened..." rows={4} {...field} /></FormControl><FormMessage /></FormItem>
            )}/>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="flex items-center gap-1"><MapPin className="h-4 w-4"/>Location</FormLabel><FormControl><Input placeholder="e.g., Workshop B, Site Road Alpha" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <FormField control={form.control} name="region" render={({ field }) => (
                    <FormItem><FormLabel>Region/Department</FormLabel><FormControl><Input placeholder="e.g., North Sector, Operations Dept." {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
            </div>
             <FormField control={form.control} name="reportedBy" render={({ field }) => (
                <FormItem><FormLabel className="flex items-center gap-1"><User className="h-4 w-4"/>Reported By</FormLabel><FormControl><Input placeholder="Name of person reporting" {...field} /></FormControl><FormMessage /></FormItem>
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
                  <h3 id="spill-response-heading" className="text-lg font-semibold">Environmental spill response</h3>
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
                          <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" {...field}>
                            {Object.entries(options).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                          </select>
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
            <Separator className="my-6" />
            <h3 className="text-lg font-medium text-muted-foreground">Classification & Impact</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="classification" render={({ field }) => (
                    <FormItem><FormLabel className="flex items-center gap-1"><Briefcase className="h-4 w-4"/>Classification (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || undefined}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select classification" /></SelectTrigger></FormControl>
                        <SelectContent>{incidentClassifications.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select><FormMessage /></FormItem>
                )}/>
                <FormField control={form.control} name="severityLevel" render={({ field }) => (
                    <FormItem><FormLabel className="flex items-center gap-1"><BarChart3 className="h-4 w-4"/>Severity (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select severity level" /></SelectTrigger></FormControl>
                        <SelectContent>
                             {severityOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                        </SelectContent>
                    </Select><FormMessage /></FormItem>
                )}/>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                <FormField control={form.control} name="isRecordable" render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 rounded-md border p-3 h-full justify-between"><FormLabel>Recordable (OSHA/Local)?</FormLabel><FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                )}/>
                 <FormField control={form.control} name="isFatality" render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 rounded-md border p-3 h-full justify-between"><FormLabel className="text-red-600">Fatality?</FormLabel><FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="border-red-500 data-[state=checked]:bg-red-600" /></FormControl><FormMessage /></FormItem>
                )}/>
                 <FormField control={form.control} name="lostWorkDays" render={({ field }) => (
                    <FormItem><FormLabel>Lost Work Days</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
            </div>
            
            <Separator className="my-6" />
            <h3 className="text-lg font-medium text-muted-foreground">Status & Follow-up</h3>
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

            </CardContent>
          </ScrollArea>
          <div className="p-4 md:p-6 border-t flex-shrink-0 flex justify-end gap-2 bg-background">
            <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
              <XCircle className="mr-2 h-4 w-4" /> Cancel
            </Button>
            <Button type="submit" className="bg-primary hover:bg-primary/90 text-primary-foreground" disabled={isSubmitting} loading={isSubmitting}>
              <Save className="mr-2 h-4 w-4" /> {initialData ? "Save incident" : "Log Incident"}
            </Button>
          </div>
        </form>
      </Form>
    </Card>
  );
}
