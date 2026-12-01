"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";



import { useRouter } from 'next/navigation';
import { SegForm, type SegFormValues } from "@/components/health-monitoring/seg-form";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, addDoc } from '@/lib/supabase/records';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SimilarExposureGroup } from '@/lib/types';
import { ArrowLeft, Users } from 'lucide-react';

const SEGS_COLLECTION = 'similarExposureGroups';

export default function NewSegPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const addSegMutation = useMutation({
    mutationFn: async (newSegData: SegFormValues) => { 
      if (!user?.uid) throw new Error("User not authenticated.");
      return addDoc(collection(db, SEGS_COLLECTION), { ...newSegData, userId: user.uid });
    },
    onSuccess: (savedRecord) => {
      queryClient.invalidateQueries({ queryKey: [SEGS_COLLECTION, user?.uid] });
      toast({ title: "SEG Created", description: "The new Similar Exposure Group has been added." });
      router.push(recordHref("similarExposureGroups", savedRecord.id));
    },
    onError: (e: Error) => toast({ title: "Error Creating SEG", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const handleSaveSeg = (data: SegFormValues) => {
    addSegMutation.mutate(data);
  };

  const handleCancel = () => {
    router.push('/health-monitoring/segs');
  };

  return (
    <div className="space-y-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Health Monitoring" />
            <PageHeading className="flex items-center gap-2">
                 Add New Similar Exposure Group (SEG)
            </PageHeading>
        </div>
      <Card className="shadow-card">
        <CardHeader>
          <CardDescription>
            Define a new SEG for grouping employees with similar health exposures.
          </CardDescription>
        </CardHeader>
        <SegForm 
          onSave={handleSaveSeg} 
          onCancel={handleCancel} 
          isSubmitting={addSegMutation.isPending}
        />
      </Card>
    </div>
  );
}
