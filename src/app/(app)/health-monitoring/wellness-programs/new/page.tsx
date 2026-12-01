"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";



import { useRouter } from 'next/navigation';
import { WellnessProgramForm, type WellnessProgramFormValues } from "@/components/health-monitoring/wellness-program-form";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, addDoc, Timestamp } from '@/lib/supabase/records';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { WellnessProgram } from '@/lib/types';
import { parseISO } from 'date-fns';
import { ArrowLeft, Award } from 'lucide-react';

const WELLNESS_PROGRAMS_COLLECTION = 'wellnessPrograms';

export default function NewWellnessProgramPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const addWellnessProgramMutation = useMutation({
    mutationFn: async (newProgramData: WellnessProgramFormValues) => { 
      if (!user?.uid) throw new Error("User not authenticated.");
      const dataForDb = { 
        ...newProgramData, 
        userId: user.uid, 
        startDate: Timestamp.fromDate(parseISO(newProgramData.startDate as string)),
        endDate: newProgramData.endDate ? Timestamp.fromDate(parseISO(newProgramData.endDate as string)) : null,
      };
      return addDoc(collection(db, WELLNESS_PROGRAMS_COLLECTION), dataForDb);
    },
    onSuccess: (savedRecord) => {
      queryClient.invalidateQueries({ queryKey: [WELLNESS_PROGRAMS_COLLECTION, user?.uid] });
      toast({ title: "Wellness Program Added", description: "The new Wellness Program has been added." });
      router.push(recordHref("wellnessPrograms", savedRecord.id));
    },
    onError: (e: Error) => toast({ title: "Error Adding Wellness Program", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const handleSaveWellnessProgram = (data: WellnessProgramFormValues) => {
    addWellnessProgramMutation.mutate(data);
  };

  const handleCancel = () => {
    router.push('/health-monitoring/wellness-programs');
  };

  return (
    <div className="space-y-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Health Monitoring" />
            <PageHeading className="flex items-center gap-2">
                 Add New Wellness Program
            </PageHeading>
        </div>
      <Card className="shadow-card">
        <CardHeader>
          <CardDescription>
            Define a new employee wellness program.
          </CardDescription>
        </CardHeader>
        <WellnessProgramForm 
          onSave={handleSaveWellnessProgram} 
          onCancel={handleCancel}
          isSubmitting={addWellnessProgramMutation.isPending}
        />
      </Card>
    </div>
  );
}
