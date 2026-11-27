
"use client";
import { Skeleton } from "@/components/ui/skeleton";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
import { User as UserIcon, Globe, Save } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import { countries } from "@/lib/countries";

const profileUpdateSchema = z.object({
  displayName: z.string().min(2, "Display name must be at least 2 characters.").max(50, "Display name too long."),
  country: z.string().min(2, "Country is required.").max(100, "Country name is too long."),
});

type ProfileUpdateFormValues = z.infer<typeof profileUpdateSchema>;

interface ProfileUpdateFormProps {
  initialDisplayName: string;
  initialCountry: string;
  onUpdate: (data: ProfileUpdateFormValues) => void;
  isSubmitting: boolean;
}

export function ProfileUpdateForm({ initialDisplayName, initialCountry, onUpdate, isSubmitting }: ProfileUpdateFormProps) {
  const form = useForm<ProfileUpdateFormValues>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      displayName: initialDisplayName,
      country: initialCountry,
    },
    mode: "onChange",
  });

  const watchedDisplayName = form.watch("displayName");
  const watchedCountry = form.watch("country");
  const isChanged = watchedDisplayName !== initialDisplayName || watchedCountry !== initialCountry;


  const onSubmit = (data: ProfileUpdateFormValues) => {
    onUpdate(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4 border-t">
        <FormField
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-1 text-sm text-muted-foreground"><UserIcon className="h-4 w-4"/>Display Name</FormLabel>
              <FormControl>
                <Input placeholder="Your display name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="country"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="flex items-center gap-1 text-sm text-muted-foreground"><Globe className="h-4 w-4"/>Country of Operation</FormLabel>
              <Combobox
                options={countries}
                value={field.value}
                onChange={(value) => form.setValue("country", value)}
                placeholder="Select country..."
                searchPlaceholder=""
                searchLabel="Search countries"
               
              />
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={isSubmitting || !isChanged} className="w-full sm:w-auto" loading={isSubmitting}>
          {isSubmitting && <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />}
          <Save className="mr-2 h-4 w-4" /> Save Changes
        </Button>
      </form>
    </Form>
  );
}
