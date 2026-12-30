"use client";

import { FormActions } from "@/components/ui/form-actions";


import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users, Info, Activity } from "lucide-react";
import type { SimilarExposureGroup } from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const segFormSchema = z.object({
  name: z.string().min(2, "SEG name must be at least 2 characters.").max(150),
  description: z.string().max(500, "Description is too long.").optional(),
  riskProfileNotes: z.string().max(2000, "Risk profile notes are too long.").optional(),
});

export type SegFormValues = z.infer<typeof segFormSchema>;

interface SegFormProps {
  initialData?: SimilarExposureGroup | null;
  onSave: (data: SegFormValues) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

export function SegForm({ initialData, onSave, onCancel, isSubmitting }: SegFormProps) {
  const form = useForm<SegFormValues>({
    resolver: zodResolver(segFormSchema),
    defaultValues: {
      name: initialData?.name || "",
      description: initialData?.description || "",
      riskProfileNotes: initialData?.riskProfileNotes || "",
    },
  });

  const onSubmit = (data: SegFormValues) => {
    onSave(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <ScrollArea className="flex-1">
          <div className="min-w-0 space-y-6 p-4 sm:p-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1"><Users className="h-4 w-4"/>SEG Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Welders - Workshop A, Office Admin Staff" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1"><Info className="h-4 w-4"/>Description (Optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Briefly describe the group and their common tasks or environment." rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="riskProfileNotes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1"><Activity className="h-4 w-4"/>Risk Profile Notes (Optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Describe typical exposures (e.g., noise, dust, chemicals), potential health risks, or required controls for this SEG." rows={4} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </ScrollArea>
        <FormActions onCancel={onCancel} submitLabel={initialData ? "Save exposure group" : "Add SEG"} loading={isSubmitting} cancelDisabled={isSubmitting} />
      </form>
    </Form>
  );
}
