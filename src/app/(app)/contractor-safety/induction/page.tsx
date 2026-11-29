"use client";
import { PageHeading } from "@/components/ui/page-heading";


import { Skeleton } from "@/components/ui/skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, Timestamp } from '@/lib/supabase/records';
import { useQuery } from '@tanstack/react-query';
import type { Contractor } from '@/lib/types';
import { InductionForm } from '@/components/contractor-safety/induction-form';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, BookOpen } from "lucide-react";

const CONTRACTORS_COLLECTION = 'contractors';

export default function OnlineInductionPage() {
    const router = useRouter();
    const { user } = useAuth();

    const { data: contractors = [], isLoading: isLoadingContractors, error: contractorsError } = useQuery<Contractor[]>({
        queryKey: [CONTRACTORS_COLLECTION, user?.uid],
        queryFn: async () => {
          if (!user?.uid) return [];
          const q = query(collection(db, CONTRACTORS_COLLECTION), where("userId", "==", user.uid), where("inductionCompleted", "==", false));
          const snapshot = await getDocs(q);
          return snapshot.docs.map(docSnap => ({ 
              id: docSnap.id, 
              ...docSnap.data(), 
              inductionDate: docSnap.data().inductionDate instanceof Timestamp ? toIso(docSnap.data().inductionDate) : docSnap.data().inductionDate,
          } as Contractor));
        },
        enabled: !!user?.uid,
    });

    const handleCancel = () => {
        router.push('/contractor-safety');
    };

    if (isLoadingContractors) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-10 w-64" />
                <Card><CardHeader><Skeleton className="h-8 w-1/2" /></CardHeader><CardContent><div className="flex justify-center items-center h-48"><Skeleton className="h-36 w-full rounded-md" aria-hidden="true" /></div></CardContent></Card>
            </div>
        );
    }
    
    if (contractorsError) {
        return <div className="text-red-500 text-center py-10">Error loading contractor data. Please try again later.</div>;
    }

    return (
        <div className="space-y-6">
             <div className="flex min-w-0 flex-wrap items-center gap-3">
                <Button variant="outline" size="icon" onClick={handleCancel} aria-label="Back to Contractor Safety">
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <PageHeading className="flex items-center gap-2">
                    Contractor Online Safety Induction
                </PageHeading>
            </div>
            
            {contractors.length === 0 ? (
                 <Card>
                    <CardHeader>
                        <CardTitle>No Contractors Pending Induction</CardTitle>
                        <CardDescription>All registered contractors have completed their safety induction.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={handleCancel}>Back to Contractor Safety</Button>
                    </CardContent>
                </Card>
            ) : (
                <InductionForm contractors={contractors} />
            )}
        </div>
    );
}

