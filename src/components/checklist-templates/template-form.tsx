
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlusCircle, Save, Trash2, XCircle, MessageSquare, User, FileText, BookCheck, SearchCheck } from "lucide-react";
import type { ChecklistTemplate } from "@/lib/types";
import { requiredEvidenceFor } from "@/lib/checklist-evidence";
import { ScrollArea } from "../ui/scroll-area";

const checklistItemTemplateSchema = z.object({
  id: z.string(),
  text: z.string().min(1, "Item text cannot be empty.").max(500, "Item text is too long."),
  auditCriteriaReference: z.string().max(250, "Audit criteria reference is too long.").optional(),
  requiredObjectiveEvidence: z.string().trim().min(1, "Enter the required objective evidence for this question.").max(2000, "Required objective evidence must be 2,000 characters or fewer."),
  evidenceGatheringPrompt: z.string().max(500, "Evidence gathering prompt is too long.").optional(),
  observationPrompt: z.string().max(500, "Observation prompt is too long.").optional(),
  defaultResponsiblePerson: z.string().max(100, "Responsible person name is too long.").optional(),
  defaultComments: z.string().max(1000, "Comments are too long.").optional(),
});

const templateFormSchema = z.object({
  name: z.string().min(3, "Template name must be at least 3 characters.").max(100, "Template name is too long."),
  items: z.array(checklistItemTemplateSchema).min(1, "A template must have at least one checklist item."),
});

type TemplateFormValues = z.infer<typeof templateFormSchema>;

function createQuestion(): TemplateFormValues["items"][number] {
  return {
    id: crypto.randomUUID(),
    text: "",
    auditCriteriaReference: "",
    requiredObjectiveEvidence: "",
    evidenceGatheringPrompt: "",
    observationPrompt: "",
    defaultResponsiblePerson: "",
    defaultComments: "",
  };
}

interface TemplateFormProps {
  initialData?: Partial<ChecklistTemplate> | null;
  onSave: (data: TemplateFormValues) => void;
  onCancel: () => void;
  isEditing: boolean;
  isSubmitting?: boolean;
}

export function TemplateForm({ initialData, onSave, onCancel, isEditing, isSubmitting }: TemplateFormProps) {
  const form = useForm<TemplateFormValues>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: {
      name: initialData?.name || "",
      items: initialData?.items?.length ? initialData.items.map(item => ({
        ...item,
        auditCriteriaReference: item.auditCriteriaReference || "",
        requiredObjectiveEvidence: requiredEvidenceFor(item),
        evidenceGatheringPrompt: item.evidenceGatheringPrompt || "",
        observationPrompt: item.observationPrompt || "",
        defaultResponsiblePerson: item.defaultResponsiblePerson || "",
        defaultComments: item.defaultComments || "",
      })) : [createQuestion()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const onSubmit = (data: TemplateFormValues) => {
    onSave(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>{isEditing ? "Edit Checklist Template" : "Create New Checklist Template"}</CardTitle>
            <CardDescription>
              Add each question and specify the evidence the auditor should check.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Template Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Monthly Workshop Inspection (ISO 19011 Aligned)" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3">
              <h2 className="text-sm font-medium">Checklist Questions</h2>
              <ScrollArea className="h-[min(400px,55dvh)] rounded-md border pr-3">
                <div className="space-y-3 p-3">
                {fields.map((item, index) => (
                  <Card key={item.id} className="p-3 bg-secondary/30 shadow-card space-y-3">
                    <div className="flex items-start gap-2">
                      <FormField
                        control={form.control}
                        name={`items.${index}.text`}
                        render={({ field }) => (
                          <FormItem className="min-w-0 flex-1">
                            <FormLabel className="text-sm font-medium">Item {index + 1} Text / Question</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder={`Enter question or check for item ${index + 1}`}
                                {...field}
                                rows={2}
                                className="bg-background"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => remove(index)}
                        className="mt-6 h-11 w-11 shrink-0 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span className="sr-only">Remove question {index + 1}</span>
                      </Button>
                    </div>

                    <FormField
                      control={form.control}
                      name={`items.${index}.requiredObjectiveEvidence`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Required Objective Evidence</FormLabel>
                          <FormControl>
                            <Textarea
                              {...field}
                              aria-required="true"
                              rows={3}
                              className="bg-background"
                              placeholder="List the records, observations or other verifiable evidence needed to answer this question."
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                        control={form.control}
                        name={`items.${index}.auditCriteriaReference`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <BookCheck className="h-3 w-3"/>
                                Optional Audit Criteria Reference
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g., ISO 9001 Cl. 7.2, Procedure XYZ Rev.2"
                                {...field}
                                className="bg-background text-base sm:text-sm"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`items.${index}.evidenceGatheringPrompt`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <SearchCheck className="h-3 w-3"/>
                                Optional Evidence Gathering Prompt
                            </FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="e.g., Review training records; Observe process; Interview staff"
                                {...field}
                                rows={1}
                                className="bg-background text-base sm:text-sm"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                     <FormField
                        control={form.control}
                        name={`items.${index}.observationPrompt`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <MessageSquare className="h-3 w-3"/>
                                Optional Initial Observation Prompt/Guidance
                            </FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="e.g., Check for oil leaks under the machine. Ensure safety guard is in place."
                                {...field}
                                rows={1}
                                className="bg-background text-base sm:text-sm"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`items.${index}.defaultResponsiblePerson`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <User className="h-3 w-3"/>
                                Optional Default Responsible Person
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g., Area Supervisor"
                                {...field}
                                className="bg-background text-base sm:text-sm"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`items.${index}.defaultComments`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                <FileText className="h-3 w-3"/>
                                Optional Default Comments/Notes
                            </FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="e.g., Refer to procedure XYZ for details."
                                {...field}
                                rows={1}
                                className="bg-background text-base sm:text-sm"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                  </Card>
                ))}
                </div>
              </ScrollArea>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => append(createQuestion())}
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add Question
              </Button>
               <FormField name="items" control={form.control} render={() => <FormMessage />} />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row">
          <Button type="submit" className="min-h-11 bg-primary hover:bg-primary/90" loading={isSubmitting}>
            <Save className="mr-2 h-4 w-4" /> {isEditing ? "Save checklist template" : "Create checklist template"}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={onCancel}>
            <XCircle className="mr-2 h-4 w-4" /> Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
