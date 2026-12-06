"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";


import { toIso } from "@/lib/supabase/serialization";

import { useRouter, useParams } from 'next/navigation';
import { PtwSupervisionForm, type PtwSupervisionFormValues } from "@/components/contractor-safety/ptw-supervision-form";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, addDoc, Timestamp, doc, getDoc } from '@/lib/supabase/records';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PtwSupervisionRecord, PermitToWork } from '@/lib/types';
import { parseISO, format } from 'date-fns';
import { ArrowLeft, Search } from 'lucide-react';

const PTW_SUPERVISION_RECORDS_COLLECTION = 'ptwSupervisionRecords';
const PTWS_COLLECTION = 'permitsToWork';

export default function NewPtwSupervisionPage() {
  const router = useRouter();
  const params = useParams();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const ptwId = params.ptwId as string;

  const { data: ptw, isLoading: isLoadingPtw, error: ptwError } = useQuery<PermitToWork | null>({
    queryKey: [PTWS_COLLECTION, ptwId, user?.uid],
    queryFn: async () => {
      if (!user?.uid || !ptwId) return null;
      const ptwRef = doc(db, PTWS_COLLECTION, ptwId);
      const ptwSnap = await getDoc(ptwRef);
      if (ptwSnap.exists() && ptwSnap.data().userId === user.uid) {
        const data = ptwSnap.data();
        return { 
          id: ptwSnap.id, 
          ...data,
          startDate: toIso(data.startDate),
          endDate: toIso(data.endDate),
          authorizationDate: data.authorizationDate ? toIso(data.authorizationDate) : undefined,
          closureDate: data.closureDate ? toIso(data.closureDate) : undefined,
        } as PermitToWork;
      }
      return null;
    },
    enabled: !!user?.uid && !!ptwId,
  });

  const addSupervisionMutation = useMutation({
    mutationFn: async (newData: PtwSupervisionFormValues) => {
      if (!user?.uid || !ptw) throw new Error("User or PTW data missing.");
      const dataForDb = {
        userId: user.uid,
        ptwId: ptw.id,
        ptwNumber: ptw.ptwNumber,
        ...newData,
        supervisionDate: Timestamp.fromDate(parseISO(newData.supervisionDate as string)),
      };
      return addDoc(collection(db, PTW_SUPERVISION_RECORDS_COLLECTION), dataForDb);
    },
    onSuccess: (savedRecord) => {
      queryClient.invalidateQueries({ queryKey: [PTW_SUPERVISION_RECORDS_COLLECTION, ptwId, user?.uid] });
      toast({ title: "Supervision Record Added", description: "The new supervision record has been successfully logged." });
      router.push(recordHref("ptwSupervisionRecords", savedRecord.id));
    },
    onError: (e: Error) => toast({ title: "Error Adding Record", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const handleSave = (data: PtwSupervisionFormValues) => {
    addSupervisionMutation.mutate(data);
  };

  const handleCancel = () => {
    router.push(`/permit-to-work/${ptwId}/supervision`);
  };

  if (isLoadingPtw) {
    return (
      <div className="space-y-6"><Skeleton className="h-10 w-64" /><Card><CardHeader><Skeleton className="h-8 w-1/2" /></CardHeader><CardContent className="space-y-4">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</CardContent></Card></div>
    );
  }

  if (ptwError || !ptw) {
    return (
      <div className="space-y-6"><BackButton onClick={handleCancel} label="Back to Permit to Work" /><Card><CardHeader><CardTitle>Error</CardTitle></CardHeader><CardContent><p>Could not load the associated Permit to Work.</p></CardContent></Card></div>
    );
  }


  return (
    <div className="space-y-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Supervision List" />
            <PageHeading className="flex items-center gap-2">New Supervision for PTW: {ptw.ptwNumber}</PageHeading>
        </div>
      <Card className="shadow-card">
        <PtwSupervisionForm 
          ptwNumber={ptw.ptwNumber}
          onSave={handleSave} 
          onCancel={handleCancel}
          isSubmitting={addSupervisionMutation.isPending}
        />
      </Card>
    </div>
  );
}
