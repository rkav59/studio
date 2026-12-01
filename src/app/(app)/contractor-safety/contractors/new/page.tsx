"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";



import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ContractorForm, type ContractorFormDataWithFiles } from "@/components/contractor-safety/contractor-form";
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db, storage } from '@/lib/supabase/client';
import { collection, addDoc, Timestamp, doc, setDoc } from '@/lib/supabase/records';
import { uploadContractorDocument, ref as storageRef } from "@/lib/supabase/storage";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import type { ContractorDocument } from '@/lib/types';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';

const CONTRACTORS_COLLECTION = 'contractors';

export default function NewContractorPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [uploadProgress, setUploadProgress] = useState<Map<string, number>>(new Map());


  const addContractorMutation = useMutation({
    mutationFn: async (formData: ContractorFormDataWithFiles) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      
      const { documentFiles, documentsToRemove, ...contractorData } = formData; 
      const contractorDocRef = doc(collection(db, CONTRACTORS_COLLECTION));

      const processedDocuments: ContractorDocument[] = await Promise.all(
        (contractorData.documents || []).map(async (docData) => {
          const fileToUpload = documentFiles?.get(docData.id);
          if (fileToUpload) {
            const { url, path, name, type, size } = await uploadContractorDocument(
              fileToUpload,
              user.uid,
              contractorDocRef.id,
              docData.id,
              (progress) => {
                setUploadProgress(prev => new Map(prev).set(docData.id, progress));
              }
            );
            return { ...docData, fileUrl: url, filePath: path, fileName: name, fileType: type, fileSize: size };
          }
          const {fileUrl, filePath, fileName, fileSize, fileType, ...rest } = docData;
          return rest;
        })
      );

      const dataToSave = { 
        ...contractorData, 
        userId: user.uid,
        documents: processedDocuments,
        inductionDate: contractorData.inductionDate ? Timestamp.fromDate(parseISO(contractorData.inductionDate)) : null,
      };
       dataToSave.documents = dataToSave.documents.map(d => {
        const { fileUrl, filePath, fileName, fileSize, fileType, ...rest } = d;
        if (d.filePath) return d;
        return rest;
      });

      await setDoc(contractorDocRef, dataToSave);
      return contractorDocRef.id;
    },
    onSuccess: (newContractorId) => {
      queryClient.invalidateQueries({ queryKey: [CONTRACTORS_COLLECTION, user?.uid] });
      setUploadProgress(new Map());
      toast({ title: "Contractor Added", description: "The new contractor has been successfully registered." });
      router.push(recordHref("contractors", newContractorId));
    },
    onError: (e: Error) => {
        setUploadProgress(new Map());
        toast({ title: "Error Adding Contractor", description: "An unexpected error occurred. Please try again.", variant: "destructive" });
    },
  });

  const handleSaveContractor = (data: ContractorFormDataWithFiles) => {
    addContractorMutation.mutate(data);
  };

  const handleCancel = () => {
    router.push('/contractor-safety/contractors');
  };

  return (
    <div className="space-y-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Contractor Safety" />
            <PageHeading className="flex items-center gap-2">
                 Add New Contractor
            </PageHeading>
        </div>
      <ContractorForm 
        onSave={handleSaveContractor} 
        onCancel={handleCancel} 
        isSubmitting={addContractorMutation.isPending}
        uploadProgress={uploadProgress}
      />
    </div>
  );
}
