"use client";

import { useOperationalForm, type OperationalSaveResult } from "@/hooks/use-operational-form";
import { FormDraftNotice } from "@/components/ui/form-draft-notice";
import { FormActions } from "@/components/ui/form-actions";
import { FormDatePicker } from "@/components/ui/form-date-picker";


import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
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


import { ScrollArea } from "@/components/ui/scroll-area";


import type { TrainingCourse, TrainingRecord, TrainingRecordStatus, TrainingJobRoleMatrixEntry } from "@/lib/types";
import { parseISO, isValid } from 'date-fns';
import { useMemo, useEffect } from "react";

const trainingRecordFormSchema = z.object({
  employeeName: z.string().min(2, "Employee name is required.").max(150),
  jobRole: z.string().optional(),
  courseId: z.string({ required_error: "Please select a course." }).min(1, "Please select a course."),
  trainingDate: z.date({ required_error: "Training date is required." }),
  expiryDate: z.date().nullable().optional(),
  trainer: z.string().max(100).optional(),
  status: z.enum(['Planned', 'Completed'], { required_error: "Please select a status." }),
  certificateUrl: z.string().url("Must be a valid URL (e.g., https://example.com/cert.pdf)").max(500).or(z.literal("")).optional(),
  notes: z.string().max(2000).optional(),
});

export type TrainingRecordFormValues = z.infer<typeof trainingRecordFormSchema>;

interface TrainingRecordFormProps {
  courses: TrainingCourse[];
  trainingJobRoleMatrix: TrainingJobRoleMatrixEntry[];
  initialData?: TrainingRecord | null;
  onSave: (data: Omit<TrainingRecord, 'id' | 'status' | 'userId'>, currentStatus: TrainingRecordStatus) => OperationalSaveResult;
  onCancel: () => void;
  isSubmitting?: boolean;
  recoverDraft?: boolean;
}

const NO_ROLE_VALUE = "__NONE__";

export function TrainingRecordForm({ courses, trainingJobRoleMatrix, initialData, onSave, onCancel, isSubmitting, recoverDraft }: TrainingRecordFormProps) {
  const form = useForm<TrainingRecordFormValues>({
    mode: "onTouched",
    resolver: zodResolver(trainingRecordFormSchema),
    defaultValues: {
      employeeName: initialData?.employeeName || "",
      jobRole: initialData?.jobRole || NO_ROLE_VALUE,
      courseId: initialData?.courseId || "",
      trainingDate: initialData?.trainingDate ? parseISO(initialData.trainingDate) : new Date(),
      expiryDate: initialData?.expiryDate ? parseISO(initialData.expiryDate) : null,
      trainer: initialData?.trainer || "",
      status: (initialData?.status === 'Planned' || initialData?.status === 'Completed') ? initialData.status : 'Planned',
      certificateUrl: initialData?.certificateUrl || "",
      notes: initialData?.notes || "",
    },
  });
  
  const watchedJobRole = useWatch({ control: form.control, name: "jobRole" });

  const availableCoursesForRole = useMemo(() => {
    if (watchedJobRole && watchedJobRole !== NO_ROLE_VALUE) {
      const roleMatrixEntry = trainingJobRoleMatrix.find(r => r.jobRole === watchedJobRole);
      if (roleMatrixEntry) {
        const requiredIds = new Set(roleMatrixEntry.requiredCourseIds);
        return courses.filter(course => requiredIds.has(course.id));
      }
      return []; // If role is selected but no matrix found, show no courses
    }
    return courses; // If no role selected, show all courses
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedJobRole, trainingJobRoleMatrix, courses]);

  // Effect to reset courseId if the selected one is no longer in the available list
  useEffect(() => {
    const currentCourseId = form.getValues("courseId");
    if (currentCourseId && !availableCoursesForRole.some(c => c.id === currentCourseId)) {
      form.setValue("courseId", "");
    }
  }, [watchedJobRole, availableCoursesForRole, form]);


  const workflow = useOperationalForm(form, recoverDraft ? "training-record" : undefined);

  const onSubmit = (data: TrainingRecordFormValues) => {
    const recordToSave = {
        employeeName: data.employeeName,
        jobRole: data.jobRole === NO_ROLE_VALUE ? undefined : data.jobRole,
        courseId: data.courseId,
        trainingDate: data.trainingDate.toISOString(),
        expiryDate: data.expiryDate ? data.expiryDate.toISOString() : null,
        trainer: data.trainer,
        certificateUrl: data.certificateUrl,
        notes: data.notes,
    };
    return onSave(recordToSave, data.status as TrainingRecordStatus);
  };

  return (
    // Removed DialogContent wrapper
    <Form {...form}>
      <form onSubmit={isSubmitting ? event => event.preventDefault() : workflow.submit(onSubmit)} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {recoverDraft && <div className="px-4 pt-4 md:px-6"><FormDraftNotice {...workflow.draft} /></div>}
        {/* Removed DialogHeader */}
        <ScrollArea className="flex-1">
          <div className="min-w-0 space-y-6 p-4 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <FormField
                control={form.control}
                name="employeeName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Employee Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Full name of the employee" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="jobRole"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Job Role (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || NO_ROLE_VALUE}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a job role to filter courses" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NO_ROLE_VALUE}>None (Show All Courses)</SelectItem>
                        {trainingJobRoleMatrix.map(role => (
                          <SelectItem key={role.id} value={role.jobRole}>{role.jobRole}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>Filters the course list below based on requirements.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="courseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Course</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value} disabled={availableCoursesForRole.length === 0}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={availableCoursesForRole.length === 0 ? "No required/available courses for this role" : "Select a training course"} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {availableCoursesForRole.map(course => (
                        <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="trainingDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Training Date</FormLabel>
                    <FormDatePicker placeholder="Pick a date" selected={field.value ?? undefined} onSelect={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expiryDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Expiry Date (Optional)</FormLabel>
                    <FormDatePicker placeholder="Pick an expiry date" selected={field.value ?? undefined} onSelect={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Record Status</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                            <SelectTrigger>
                            <SelectValue placeholder="Set training status" />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                            <SelectItem value="Planned">Planned</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                        </SelectContent>
                        </Select>
                        <FormDescription>Set to 'Planned' for upcoming training, or 'Completed' for finished training. 'Expired' or 'Requires Renewal' will be shown automatically based on Expiry Date.</FormDescription>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="trainer"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Trainer/Provider (Optional)</FormLabel>
                        <FormControl>
                        <Input placeholder="Name of trainer or training provider" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
            </div>

            <FormField
              control={form.control}
              name="certificateUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Certificate URL (Optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://example.com/path/to/certificate.pdf" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (Optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Any additional notes about this training record..." rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </ScrollArea>
        <FormActions disabled={workflow.draft.state === "recoverable"} onCancel={() => workflow.guardCancel(onCancel)} submitLabel={initialData ? "Save training record" : "Create Record"} loading={isSubmitting} cancelDisabled={isSubmitting} />
      </form>
    </Form>
    // Removed DialogContent closing tag
  );
}
