"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";



import { useRouter } from 'next/navigation';
import { IhSampleForm, type IhSampleFormValues } from "@/components/health-monitoring/ih-sample-form";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, addDoc, Timestamp, query, where, getDocs } from '@/lib/supabase/records';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SimilarExposureGroup, IndustrialHygieneSample } from '@/lib/types';
import { parseISO } from 'date-fns';
import { ArrowLeft, FlaskConical } from 'lucide-react';

const IH_SAMPLES_COLLECTION = 'industrialHygieneSamples';
const SEGS_COLLECTION = 'similarExposureGroups';

export default function NewIhSamplePage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: segs = [], isLoading: isLoadingSegs, error: segsError } = useQuery<SimilarExposureGroup[]>({
    queryKey: [SEGS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, SEGS_COLLECTION), where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as SimilarExposureGroup));
    },
    enabled: !!user?.uid,
  });

  const addIhSampleMutation = useMutation({
    mutationFn: async (newIhSampleData: IhSampleFormValues) => { 
      if (!user?.uid) throw new Error("User not authenticated.");
      const dataForDb = { 
        ...newIhSampleData, 
        userId: user.uid, 
        sampleDate: Timestamp.fromDate(parseISO(newIhSampleData.sampleDate as string)) 
      };
      return addDoc(collection(db, IH_SAMPLES_COLLECTION), dataForDb);
    },
    onSuccess: (savedRecord) => {
      queryClient.invalidateQueries({ queryKey: [IH_SAMPLES_COLLECTION, user?.uid] });
      toast({ title: "IH Sample Logged", description: "The new Industrial Hygiene Sample has been added." });
      router.push(recordHref("industrialHygieneSamples", savedRecord.id));
    },
    onError: (e: Error) => toast({ title: "Error Logging IH Sample", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const handleSaveIhSample = (data: IhSampleFormValues) => {
    addIhSampleMutation.mutate(data);
  };

  const handleCancel = () => {
    router.push('/health-monitoring/ih-samples');
  };
  
  if (isLoadingSegs) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Card className="shadow-card">
          <CardHeader><Skeleton className="h-8 w-1/2" /></CardHeader>
           <CardContent className="p-6 space-y-4">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            </CardContent>
        </Card>
      </div>
    );
  }

  if (segsError) {
     return <div className="text-red-500 text-center py-10">Error loading SEGs. Please try again later.</div>;
  }

  return (
    <div className="space-y-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Health Monitoring" />
            <PageHeading className="flex items-center gap-2">
                 Log New Industrial Hygiene Sample
            </PageHeading>
        </div>
      <Card className="shadow-card">
        <CardHeader>
          <CardDescription>
            Enter details for a new industrial hygiene sample.
          </CardDescription>
        </CardHeader>
        <IhSampleForm 
          segs={segs}
          onSave={handleSaveIhSample} 
          onCancel={handleCancel}
          isSubmitting={addIhSampleMutation.isPending}
        />
      </Card>
    </div>
  );
}
