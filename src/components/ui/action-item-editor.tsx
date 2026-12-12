"use client";

import { format, parseISO } from "date-fns";
import { PlusCircle } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "./button";
import { Card } from "./card";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "./form";
import { FormDatePicker } from "./form-date-picker";
import { Input } from "./input";
import { RecordAction } from "./record-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { Textarea } from "./textarea";

export const actionItemStatuses = ["Open", "In Progress", "Completed", "Deferred"] as const;
type ActionItem = {
  id: string;
  description: string;
  assignedTo: string;
  dueDate?: string;
  status: typeof actionItemStatuses[number];
};

export function ActionItemEditor() {
  const { control } = useFormContext<{ actionItems?: ActionItem[] }>();
  const { fields, append, remove } = useFieldArray({ control, name: "actionItems" });
  return (
    <>
      {fields.map((item, index) => (
        <Card key={item.id} className="space-y-3 p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Action Item #{index + 1}</h3>
            <RecordAction action="delete" label={`Remove action item ${index + 1}`} onClick={() => remove(index)} />
          </div>
          <FormField control={control} name={`actionItems.${index}.description`} render={({ field }) => (
            <FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="Specific action required" rows={2} {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <div className="grid gap-3 md:grid-cols-3">
            <FormField control={control} name={`actionItems.${index}.assignedTo`} render={({ field }) => (
              <FormItem><FormLabel>Assigned To</FormLabel><FormControl><Input placeholder="Name or Team" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={control} name={`actionItems.${index}.dueDate`} render={({ field }) => (
              <FormItem>
                <FormLabel>Due Date (Optional)</FormLabel>
                <FormDatePicker placeholder="Pick due date" selected={field.value ? parseISO(field.value) : undefined}
                  onSelect={date => field.onChange(date ? format(date, "yyyy-MM-dd") : "")} />
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={control} name={`actionItems.${index}.status`} render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl><SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger></FormControl>
                  <SelectContent>{actionItemStatuses.map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />
          </div>
        </Card>
      ))}
      <Button type="button" variant="outline" onClick={() => append({ id: crypto.randomUUID(), description: "", assignedTo: "", status: "Open" })}>
        <PlusCircle aria-hidden="true" /> Add Action Item
      </Button>
      <FormField name="actionItems" control={control} render={() => <FormMessage />} />
    </>
  );
}
