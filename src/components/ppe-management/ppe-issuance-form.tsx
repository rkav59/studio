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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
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

import { PackagePlus, RotateCcw, HelpCircle } from "lucide-react";
import type { PpeItem, PpeIssuanceRecord, PpeJobRoleMatrixEntry } from "@/lib/types";
import { parseISO, isValid } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useMemo, useEffect } from "react";

const ppeIssuanceFormSchema = z.object({
  ppeItemId: z.string({ required_error: "Please select a PPE item." }).min(1, "Please select a PPE item."),
  employeeName: z.string().min(2, "Employee name is required.").max(150),
  jobRole: z.string().optional(),
  issuedDate: z.date({ required_error: "Issued date is required." }),
  quantityIssued: z.coerce.number().min(1, "Quantity must be at least 1.").int(),
  notes: z.string().max(1000).optional(),
  expectedReturnDate: z.date().nullable().optional(),
  actualReturnDate: z.date().nullable().optional(),
  returnNotes: z.string().max(1000).optional(),
}).refine(data => !data.actualReturnDate || !data.expectedReturnDate || data.actualReturnDate >= data.expectedReturnDate, {
    message: "Actual return date cannot be before the expected return date.",
    path: ["actualReturnDate"],
});


export type PpeIssuanceFormValues = z.infer<typeof ppeIssuanceFormSchema>;

interface PpeIssuanceFormProps {
  ppeItems: PpeItem[];
  ppeJobRoleMatrix: PpeJobRoleMatrixEntry[];
  initialData?: PpeIssuanceRecord | null;
  onSave: (data: PpeIssuanceFormValues) => OperationalSaveResult;
  onCancel: () => void;
  isSubmitting?: boolean;
  recoverDraft?: boolean;
}

const NO_ROLE_VALUE = "__NONE__";

export function PpeIssuanceForm({ ppeItems, ppeJobRoleMatrix, initialData, onSave, onCancel, isSubmitting, recoverDraft }: PpeIssuanceFormProps) {
  const isEditing = !!initialData?.id;

  const availableItemsForRole = (role?: string) => {
    const baseAvailableItems = ppeItems.filter(item => 
        (item.status || 'Available') === 'Available' || item.id === initialData?.ppeItemId
    );
    if (role && role !== NO_ROLE_VALUE) {
        const roleMatrixEntry = ppeJobRoleMatrix.find(r => r.jobRole === role);
        if (roleMatrixEntry) {
            const requiredIds = roleMatrixEntry.requiredPpeItemIds;
            return baseAvailableItems.filter(item => requiredIds.includes(item.id));
        }
        return [];
    }
    return baseAvailableItems;
  };
  
  const form = useForm<PpeIssuanceFormValues>({
    mode: "onTouched",
    resolver: zodResolver(ppeIssuanceFormSchema),
    defaultValues: {
      ppeItemId: initialData?.ppeItemId || (availableItemsForRole(initialData?.jobRole).length > 0 ? availableItemsForRole(initialData?.jobRole)[0].id : ""),
      employeeName: initialData?.employeeName || "",
      jobRole: initialData?.jobRole || NO_ROLE_VALUE,
      issuedDate: initialData?.issuedDate ? parseISO(initialData.issuedDate) : new Date(),
      quantityIssued: initialData?.quantityIssued || 1,
      notes: initialData?.notes || "",
      expectedReturnDate: initialData?.expectedReturnDate ? parseISO(initialData.expectedReturnDate) : null,
      actualReturnDate: initialData?.actualReturnDate ? parseISO(initialData.actualReturnDate) : null,
      returnNotes: initialData?.returnNotes || "",
    },
  });
  
  const watchedJobRole = form.watch("jobRole");

  const availablePpeItems = useMemo(() => {
    return availableItemsForRole(watchedJobRole);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ppeItems, initialData?.ppeItemId, watchedJobRole, ppeJobRoleMatrix]);

  useEffect(() => {
    const currentPpeId = form.getValues("ppeItemId");
    if (!availablePpeItems.some(item => item.id === currentPpeId)) {
        form.setValue("ppeItemId", availablePpeItems.length > 0 ? availablePpeItems[0].id : "");
    }
  }, [watchedJobRole, availablePpeItems, form]);


  const workflow = useOperationalForm(form, recoverDraft ? "ppe-issuance" : undefined);

  const onSubmit = (data: PpeIssuanceFormValues) => {
    const dataToSave = {
        ...data,
        jobRole: data.jobRole === NO_ROLE_VALUE ? undefined : data.jobRole,
    };
    return onSave(dataToSave);
  };

  return (
     <Card className="flex min-h-0 min-w-0 flex-1 flex-col">
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex items-center gap-2">
            <PackagePlus className="h-6 w-6 text-accent-foreground" />
            {isEditing ? "Edit PPE Issuance Record" : "Log New PPE Issuance"}
        </CardTitle>
        <CardDescription>
          {isEditing ? "Update details for this PPE issuance." : "Enter details for issuing PPE to an employee."}
        </CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={isSubmitting ? event => event.preventDefault() : workflow.submit(onSubmit)} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {recoverDraft && <div className="px-4 pt-4 md:px-6"><FormDraftNotice {...workflow.draft} /></div>}
          <ScrollArea className="flex-1">
            <CardContent className="min-w-0 space-y-6 p-4 sm:p-6">
              <FormField control={form.control} name="employeeName" render={({ field }) => (
                <FormItem><FormLabel>Employee Name</FormLabel><FormControl><Input placeholder="Employee's full name" {...field} /></FormControl><FormMessage /></FormItem>
              )}/>
              
              <FormField
                control={form.control}
                name="jobRole"
                render={({ field }) => (
                <FormItem>
                    <FormLabel>Job Role (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || NO_ROLE_VALUE}>
                    <FormControl>
                        <SelectTrigger>
                        <SelectValue placeholder="Select a job role to filter PPE" />
                        </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                        <SelectItem value={NO_ROLE_VALUE}>None (Show All PPE)</SelectItem>
                        {ppeJobRoleMatrix.map(role => (
                        <SelectItem key={role.id} value={role.jobRole}>{role.jobRole}</SelectItem>
                        ))}
                    </SelectContent>
                    </Select>
                    <FormDescription>Filters the PPE list below.</FormDescription>
                    <FormMessage />
                </FormItem>
                )}
            />

              <FormField control={form.control} name="ppeItemId" render={({ field }) => (
                <FormItem><FormLabel>PPE Item</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value} disabled={availablePpeItems.length === 0}>
                    <FormControl><SelectTrigger><SelectValue placeholder={availablePpeItems.length === 0 ? "No available PPE items for this role" : "Select PPE item"} /></SelectTrigger></FormControl>
                    <SelectContent>
                        {availablePpeItems.map(item => <SelectItem key={item.id} value={item.id}>{item.name} (Stock: {item.currentStock})</SelectItem>)}
                    </SelectContent>
                  </Select><FormMessage /></FormItem>
              )}/>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField control={form.control} name="quantityIssued" render={({ field }) => (
                      <FormItem className="flex flex-col"><FormLabel>Quantity Issued</FormLabel><FormControl><Input type="number" inputMode="numeric" {...field} /></FormControl><FormMessage /></FormItem>
                  )}/>
                  <FormField control={form.control} name="issuedDate" render={({ field }) => (
                    <FormItem className="flex flex-col"><FormLabel>Issued Date</FormLabel>
                    <FormDatePicker placeholder="Pick issued date" selected={field.value ?? undefined} onSelect={field.onChange} /><FormMessage /></FormItem>
                )}/>
              </div>

              <Separator className="my-4" />
              
              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea placeholder="Any additional notes for this issuance..." rows={2} {...field} /></FormControl><FormMessage /></FormItem>
              )}/>

              <Separator className="my-4" />
              <div>
                <h3 className="type-title mb-2">Return Details (Optional)</h3>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField control={form.control} name="expectedReturnDate" render={({ field }) => (
                      <FormItem className="flex flex-col"><FormLabel>Expected Return Date</FormLabel>
                      <FormDatePicker placeholder="Pick expected return date" selected={field.value ?? undefined} onSelect={field.onChange} /><FormMessage /></FormItem>
                    )}/>
                     <FormField control={form.control} name="actualReturnDate" render={({ field }) => (
                      <FormItem className="flex flex-col"><FormLabel>Actual Return Date</FormLabel>
                      <FormDatePicker placeholder="Pick actual return date" selected={field.value ?? undefined} onSelect={field.onChange} /><FormMessage /></FormItem>
                    )}/>
                  </div>
                  <FormField control={form.control} name="returnNotes" render={({ field }) => (
                      <FormItem><FormLabel>Return Notes (Optional)</FormLabel>
                      <FormControl>
                          <Textarea placeholder="Condition of returned item, any issues noted..." rows={2} {...field} />
                      </FormControl><FormMessage /></FormItem>
                  )}/>
                </div>
              </div>
            </CardContent>
          </ScrollArea>
          <FormActions disabled={workflow.draft.state === "recoverable"} onCancel={() => workflow.guardCancel(onCancel)} submitLabel={isEditing ? "Save PPE issuance" : "Log Issuance"} loading={isSubmitting} cancelDisabled={isSubmitting} />
        </form>
      </Form>
    </Card>
  );
}
