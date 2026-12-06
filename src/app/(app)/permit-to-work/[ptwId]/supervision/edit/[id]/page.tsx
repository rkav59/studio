"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";


import { toIso } from "@/lib/supabase/serialization";

import { useRouter, useParams } from 'next/navigation';
import { PtwSupervisionForm, type PtwSupervisionFormValues } from "@/components/contractor-safety/ptw-supervision-form";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { doc, getDoc, updateDoc, Timestamp, collection, query, where, getDocs } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { PtwSupervisionRecord, PermitToWork } from '@/lib/types';
import { parseISO, format } from 'date-fns';
import { ArrowLeft, Search } from 'lucide-react';

const PTW_SUPERVISION_RECORDS_COLLECTION = 'ptwSupervisionRecords';
const PTWS_COLLECTION = 'permitsToWork';

export default function EditPtwSupervisionPage() {
  const router = useRouter();
  const params = useParams();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const ptwId = params.ptwId as string;
  const supervisionId = params.id as string;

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

  const { data: recordToEdit, isLoading: isLoadingRecord, error: recordError } = useQuery<PtwSupervisionRecord | null>({
    queryKey: [PTW_SUPERVISION_RECORDS_COLLECTION, supervisionId, user?.uid],
    queryFn: async () => {
      if (!user?.uid || !supervisionId) return null;
      const recordRef = doc(db, PTW_SUPERVISION_RECORDS_COLLECTION, supervisionId);
      const recordSnap = await getDoc(recordRef);
      if (recordSnap.exists() && recordSnap.data().userId === user.uid) {
        const data = recordSnap.data();
        return { 
          id: recordSnap.id, 
          ...data,
          supervisionDate: toIso(data.supervisionDate),
        } as PtwSupervisionRecord;
      }
      return null;
    },
    enabled: !!user?.uid && !!supervisionId,
  });

  const updateSupervisionMutation = useMutation({
    mutationFn: async (updatedData: PtwSupervisionRecord) => {
      if (!user?.uid || !updatedData.id) throw new Error("User or record ID missing.");
      const { id, ...dataToUpdate } = updatedData;
      const recordRef = doc(db, PTW_SUPERVISION_RECORDS_COLLECTION, id);
      const dataForDb = {
        ...dataToUpdate,
        userId: user.uid,
        supervisionDate: Timestamp.fromDate(parseISO(dataToUpdate.supervisionDate as string)),
      };
      await updateDoc(recordRef, dataForDb);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [PTW_SUPERVISION_RECORDS_COLLECTION, ptwId, user?.uid] });
      toast({ title: "Supervision Record Updated", description: `Record for PTW #${variables.ptwNumber} has been updated.` });
      router.push(recordHref("ptwSupervisionRecords", supervisionId));
    },
    onError: (e: Error) => toast({ title: "Error Updating Record", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });


  const handleSave = (formData: PtwSupervisionFormValues) => {
    if (!recordToEdit || !ptw) return;
    const dataToSave: PtwSupervisionRecord = {
      ...recordToEdit,
      ...formData,
      supervisionDate: parseISO(formData.supervisionDate).toISOString(),
    };
    updateSupervisionMutation.mutate(dataToSave);
  };

  const handleCancel = () => {
    router.push(`/permit-to-work/${ptwId}/supervision`);
  };

  if (isLoadingPtw || isLoadingRecord) {
    return (
      <div className="space-y-6"><Skeleton className="h-10 w-64" /><Card><CardHeader><Skeleton className="h-8 w-1/2" /></CardHeader><CardContent className="space-y-4">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</CardContent></Card></div>
    );
  }

  if (ptwError || recordError || !ptw || !recordToEdit) {
    return (
      <div className="space-y-6"><BackButton onClick={handleCancel} label="Back to Permit to Work" /><Card><CardHeader><CardTitle>Error</CardTitle></CardHeader><CardContent><p>Supervision record or associated PTW not found.</p></CardContent></Card></div>
    );
  }

  return (
    <div className="space-y-6">
       <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Supervision List" />
            <PageHeading className="flex items-center gap-2">Edit Supervision for PTW: {ptw.ptwNumber}</PageHeading>
        </div>
      <Card className="shadow-card">
        <PtwSupervisionForm 
            ptwNumber={ptw.ptwNumber}
            initialData={recordToEdit}
            onSave={handleSave} 
            onCancel={handleCancel}
            isSubmitting={updateSupervisionMutation.isPending}
        />
      </Card>
    </div>
  );
}
