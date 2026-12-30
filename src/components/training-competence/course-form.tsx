"use client";

import { MimoWorkflowAssistance } from "@/components/mimo/workflow-assistance";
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
// Removed Dialog imports
import type { TrainingCourse } from "@/lib/types";

import { ScrollArea } from "@/components/ui/scroll-area"; // Added ScrollArea

const courseFormSchema = z.object({
  name: z.string().min(3, "Course name must be at least 3 characters.").max(150, "Course name is too long."),
  description: z.string().max(1000, "Description is too long.").optional(),
  category: z.string().max(100, "Category name is too long.").optional(),
});

export type CourseFormValues = z.infer<typeof courseFormSchema>;

interface CourseFormProps {
  initialData?: TrainingCourse | null;
  onSave: (data: CourseFormValues) => void;
  onCancel: () => void;
  isSubmitting?: boolean; // Added for button state
}

export function CourseForm({ initialData, onSave, onCancel, isSubmitting }: CourseFormProps) {
  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      name: initialData?.name || "",
      description: initialData?.description || "",
      category: initialData?.category || "",
    },
  });

  const onSubmit = (data: CourseFormValues) => {
    onSave(data);
  };

  return (
    // Removed DialogContent wrapper
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Removed DialogHeader */}
        <ScrollArea className="flex-1 p-6 space-y-6"> {/* Added ScrollArea and padding */}
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Course Name</FormLabel>
                <FormControl>
                  <Input placeholder="e.g., Advanced First Aid, Forklift Operation" {...field} />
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
                <FormLabel>Description (Optional)</FormLabel>
                <FormControl>
                  <Textarea placeholder="Briefly describe the course content or objectives." rows={3} {...field} />
                </FormControl>
                <MimoWorkflowAssistance workflow="training" disabled={isSubmitting}
                            context={()=>form.getValues("name") ? "Training topic: " + form.getValues("name") + ". Keep the course overview under 1,000 characters." : undefined}
                            destination={{ label: "course description", maxLength: 1000, read: ()=>form.getValues("description"),
                              write: value=>form.setValue("description",value,{shouldDirty:true,shouldValidate:true}) }} />
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category (Optional)</FormLabel>
                <FormControl>
                  <Input placeholder="e.g., Safety Critical, Technical Skills, Compliance" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </ScrollArea>
        <FormActions onCancel={onCancel} submitLabel={initialData ? "Save course" : "Create Course"} loading={isSubmitting} cancelDisabled={isSubmitting} />
      </form>
    </Form>
    // Removed DialogContent closing tag
  );
}
