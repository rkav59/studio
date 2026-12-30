"use client";

import { MimoWorkflowAssistance } from "@/components/mimo/workflow-assistance";
import { ChatMarkdown } from "@/components/mimo/markdown";
import { Button } from "@/components/ui/button";
import { FormActions } from "@/components/ui/form-actions";


import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, Controller, useWatch } from "react-hook-form";
import { z } from "zod";
import { useEffect, useState } from "react"; 

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import type { PpeItem, PpeJobRoleMatrixEntry, ManualRiskAssessment } from "@/lib/types";
import { Users, Link as LinkIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../ui/select";
import { format, parseISO } from "date-fns";


const ppeJobRoleMatrixFormSchema = z.object({
  jobRole: z.string().min(2, "Job role name is required.").max(150),
  requiredPpeItemIds: z.array(z.string()).min(1, "At least one PPE item must be selected."),
  linkedRiskAssessmentId: z.string().optional(),
  linkedRiskAssessmentName: z.string().optional(),
});

export type PpeJobRoleMatrixFormValues = z.infer<typeof ppeJobRoleMatrixFormSchema>;

interface PpeJobRoleMatrixFormProps {
  ppeItems: PpeItem[];
  riskAssessments: ManualRiskAssessment[];
  initialData?: PpeJobRoleMatrixEntry | null;
  onSave: (data: PpeJobRoleMatrixFormValues) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

const NO_ASSESSMENT_VALUE = "__NONE__"; // Placeholder value for 'None' option

function ReviewPpe({ suggestion, items, current, onApply }: {
  suggestion: string;
  items: PpeItem[];
  current: string[];
  onApply: (value: string[]) => void;
}) {
  const [selected, setSelected] = useState(current);
  return <div className="min-w-0 space-y-3">
    <h3 className="type-title">Review suggested PPE</h3>
    <ChatMarkdown text={suggestion} />
    <fieldset className="max-h-48 min-w-0 space-y-1 overflow-y-auto rounded-lg bg-muted/40 px-3 pb-2">
      <legend className="py-2 text-sm font-medium">Choose items from your catalogue</legend>
      {items.map(item => <label key={item.id} className="flex min-h-11 items-center gap-3 [overflow-wrap:anywhere]">
        <Checkbox checked={selected.includes(item.id)} onCheckedChange={checked=>setSelected(previous=>
          checked ? [...new Set([...previous,item.id])] : previous.filter(id=>id!==item.id))} />
        <span>{item.name} <span className="text-sm text-muted-foreground">({item.type})</span></span>
      </label>)}
    </fieldset>
    <Button type="button" disabled={!selected.length} onClick={()=>onApply(selected)}>Apply to PPE matrix</Button>
  </div>;
}

export function PpeJobRoleMatrixForm({ ppeItems, riskAssessments, initialData, onSave, onCancel, isSubmitting }: PpeJobRoleMatrixFormProps) {
  const isEditing = !!initialData;
  const form = useForm<PpeJobRoleMatrixFormValues>({
    resolver: zodResolver(ppeJobRoleMatrixFormSchema),
    defaultValues: {
      jobRole: initialData?.jobRole || "",
      requiredPpeItemIds: initialData?.requiredPpeItemIds || [],
      linkedRiskAssessmentId: initialData?.linkedRiskAssessmentId || undefined,
      linkedRiskAssessmentName: initialData?.linkedRiskAssessmentName || undefined,
    },
  });

  const watchedLinkedRiskAssessmentId = useWatch({ control: form.control, name: 'linkedRiskAssessmentId' });

  useEffect(() => {
    if (watchedLinkedRiskAssessmentId && watchedLinkedRiskAssessmentId !== NO_ASSESSMENT_VALUE) {
      const selectedAssessment = riskAssessments.find(assessment => assessment.id === watchedLinkedRiskAssessmentId);
      if (selectedAssessment) {
        form.setValue("linkedRiskAssessmentName", `${selectedAssessment.activityOrProcess} (${format(parseISO(selectedAssessment.assessmentDate), "PPP")})`);
      } else {
        form.setValue("linkedRiskAssessmentName", undefined);
      }
    } else {
      form.setValue("linkedRiskAssessmentName", undefined);
    }
  }, [watchedLinkedRiskAssessmentId, riskAssessments, form]);

  const onSubmit = (data: PpeJobRoleMatrixFormValues) => {
    const finalData = {
        ...data,
        linkedRiskAssessmentId: data.linkedRiskAssessmentId === NO_ASSESSMENT_VALUE ? undefined : data.linkedRiskAssessmentId,
    };
    onSave(finalData);
  };

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardDescription>
          {isEditing ? "Update the required PPE for this job role." : "Specify the job role and select the standard PPE items required."}
        </CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="min-w-0 space-y-6" aria-label="PPE job role requirements">
          <CardContent className="space-y-6">
            <FormField control={form.control} name="jobRole" render={({ field }) => (
              <FormItem><FormLabel>Job Role</FormLabel><FormControl><Input placeholder="e.g., Electrician, Welder, Site Operative" {...field} /></FormControl><FormMessage /></FormItem>
            )}/>
            
            <FormField
              control={form.control}
              name="requiredPpeItemIds"
              render={() => (
                <FormItem>
                  <div className="mb-2">
                    <FormLabel className="text-base">Required PPE Items</FormLabel>
                    <FormDescription>
                      Select all PPE items typically required for this job role.
                    </FormDescription>
                    <MimoWorkflowAssistance workflow="ppe" disabled={isSubmitting || !ppeItems.length}
                      context={()=>[
                        form.getValues("jobRole") ? "Job role: " + form.getValues("jobRole") : "",
                        "Items currently in the PPE catalogue: " + ppeItems.slice(0,50).map(item=>item.name).join(", "),
                        "Identify a suitable catalogue item when supported. Clearly mark requirements the catalogue does not cover.",
                      ].filter(Boolean).join("\n")}
                      review={(suggestion, finish)=><ReviewPpe suggestion={suggestion} items={ppeItems} current={form.getValues("requiredPpeItemIds")}
                        onApply={selected=>{form.setValue("requiredPpeItemIds",selected,{shouldDirty:true,shouldValidate:true});finish();}} />} />
                  </div>
                  <Card className="max-h-60">
                    <ScrollArea className="h-full">
                      <CardContent className="p-3 space-y-1">
                        {ppeItems.map((item) => (
                          <FormField
                            key={item.id}
                            control={form.control}
                            name="requiredPpeItemIds"
                            render={({ field }) => {
                              return (
                                <FormItem
                                  key={item.id}
                                  className="flex flex-row items-center space-x-3 space-y-0 rounded-md p-2 hover:bg-muted/50 transition-colors"
                                >
                                  <FormControl>
                                    <Checkbox
                                      checked={field.value?.includes(item.id)}
                                      onCheckedChange={(checked) => {
                                        return checked
                                          ? field.onChange([...(field.value || []), item.id])
                                          : field.onChange(
                                              field.value?.filter(
                                                (value) => value !== item.id
                                              )
                                            )
                                      }}
                                    />
                                  </FormControl>
                                  <FormLabel className="text-sm font-normal cursor-pointer flex-grow">
                                    {item.name} <span className="text-xs text-muted-foreground">({item.type} - {item.category})</span>
                                  </FormLabel>
                                </FormItem>
                              )
                            }}
                          />
                        ))}
                        {ppeItems.length === 0 && <p className="text-sm text-muted-foreground p-2 text-center">No PPE items available in inventory.</p>}
                      </CardContent>
                    </ScrollArea>
                  </Card>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
                control={form.control}
                name="linkedRiskAssessmentId"
                render={({ field }) => (
                <FormItem>
                    <FormLabel className="flex items-center gap-1">
                        <LinkIcon className="h-4 w-4"/>
                        Link to Risk Assessment (Optional)
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || NO_ASSESSMENT_VALUE}>
                        <FormControl>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a risk assessment to link..." />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                            <SelectItem value={NO_ASSESSMENT_VALUE}>None</SelectItem>
                            {riskAssessments.map(assessment => (
                                <SelectItem key={assessment.id} value={assessment.id}>
                                    {assessment.activityOrProcess} ({format(parseISO(assessment.assessmentDate), "PPP")})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FormDescription>Link this job role to a relevant risk assessment for context.</FormDescription>
                    <FormMessage />
                </FormItem>
                )}
            />

          </CardContent>
          <FormActions onCancel={onCancel} submitLabel={isEditing ? "Save PPE requirements" : "Define Requirements"} loading={isSubmitting} cancelDisabled={isSubmitting} />
        </form>
      </Form>
    </Card>
  );
}
