"use client";
import { LinkedRecordTarget } from "@/components/records/linked-record-target";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";
import { contractorJobStatuses, jobStatusLabel, onboardingHref } from "@/lib/contractor-onboarding";


import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { useState, useMemo } from 'react';
import Image from "next/image";
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlusCircle, Edit2, Trash2, Eye, ClipboardList, FileText, CheckSquare, ShieldAlert, Download, Users, Settings, Search, ListChecks, ClipboardCheck, GraduationCap } from "lucide-react"; // Added ClipboardCheck, GraduationCap
import type { Contractor, PermitToWork, ContractorVettingStatus, PtwStatus, ContractorDocument, PtwSupervisionRecord, JobCard, JobCardStatus } from "@/lib/types"; // Added JobCard types
import { ContractorDetailsDialog } from "@/components/contractor-safety/contractor-details-dialog";
import { PtwDetailsDialog } from "@/components/contractor-safety/ptw-details-dialog";
import { JobCardDetailsDialog } from "@/components/contractor-safety/job-card-details-dialog"; // New import
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertTitle } from '@/components/ui/alert';
import { useAuth } from '@/contexts/auth-context';
import { db, storage } from '@/lib/supabase/client';
import { collection, query, where, getDocs, doc, deleteDoc, Timestamp, orderBy } from '@/lib/supabase/records';
import { ref as storageRef, deleteObject } from "@/lib/supabase/storage";
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from '@/lib/utils';


const CONTRACTORS_COLLECTION = 'contractors';
const PTWS_COLLECTION = 'permitsToWork';
const PTW_SUPERVISION_RECORDS_COLLECTION = 'ptwSupervisionRecords';
const JOB_CARDS_COLLECTION = 'jobCards'; // New collection constant


// Helper function to delete a single document from storage
async function deleteContractorDocumentFile(filePath: string) {
  if (!filePath) return;
  const fileRef = storageRef(storage, filePath);
  try {
    await deleteObject(fileRef);
  } catch (error: any) {
    if (error.code !== 'storage/object-not-found') {
      console.error("Error deleting file from storage:", error);
    }
  }
}


export function SafetyRegisters({ recordView }: { recordView?: "contractors" | "job-cards" | "ptws" }) {
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();

  const [viewingContractor, setViewingContractor] = useState<Contractor | null>(null);
  const [viewingPtw, setViewingPtw] = useState<PermitToWork | null>(null);
  const [viewingJobCard, setViewingJobCard] = useState<JobCard | null>(null); // New state
  const [contractorSearchTerm, setContractorSearchTerm] = useState("");
  const [contractorJobStatusFilter, setContractorJobStatusFilter] = useState("");
  const [ptwSearchTerm, setPtwSearchTerm] = useState("");
  const [jobCardSearchTerm, setJobCardSearchTerm] = useState(""); // New state

  const canManage = useMemo(() => (userProfile && ['admin', 'she_officer'].includes(userProfile.role)), [userProfile]);
  const disabledTooltipContent = "You do not have permission to perform this action.";


  // Fetch Contractors
  const { data: contractors = [], isLoading: isLoadingContractors, error: contractorsError } = useQuery<Contractor[]>({
    queryKey: [CONTRACTORS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, CONTRACTORS_COLLECTION), where("userId", "==", user.uid), orderBy("companyName")); // Ordered by companyName
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          return { 
              id: docSnap.id, ...data, 
              inductionDate: data.inductionDate instanceof Timestamp ? toIso(data.inductionDate) : data.inductionDate,
              documents: (data.documents || []).map((d: any) => ({
                  ...d,
                  uploadedDate: d.uploadedDate instanceof Timestamp ? toIso(d.uploadedDate) : d.uploadedDate,
                  expiryDate: d.expiryDate instanceof Timestamp ? toIso(d.expiryDate) : d.expiryDate,
              }))
          } as Contractor;
      });
    },
    enabled: !!user?.uid && !!recordView,
  });

  // Fetch PTWs
  const { data: ptws = [], isLoading: isLoadingPtws, error: ptwsError } = useQuery<PermitToWork[]>({
    queryKey: [PTWS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PTWS_COLLECTION), where("userId", "==", user.uid), orderBy("startDate", "desc")); // Ordered by startDate desc
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          return { 
              id: docSnap.id, ...data,
              startDate: data.startDate instanceof Timestamp ? toIso(data.startDate) : data.startDate,
              endDate: data.endDate instanceof Timestamp ? toIso(data.endDate) : data.endDate,
              authorizationDate: data.authorizationDate instanceof Timestamp ? toIso(data.authorizationDate) : data.authorizationDate,
              closureDate: data.closureDate instanceof Timestamp ? toIso(data.closureDate) : data.closureDate,
          } as PermitToWork;
      });
    },
    enabled: !!user?.uid && (recordView === "ptws" || recordView === "contractors"),
  });

  // Fetch Job Cards
  const { data: jobCards = [], isLoading: isLoadingJobCards, error: jobCardsError } = useQuery<JobCard[]>({
    queryKey: [JOB_CARDS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, JOB_CARDS_COLLECTION), where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id, ...data,
          workDate: toIso(data.workDate),
        } as JobCard;
      });
      data.sort((a,b) => new Date(b.workDate).getTime() - new Date(a.workDate).getTime());
      return data;
    },
    enabled: !!user?.uid && (recordView === "job-cards" || recordView === "contractors"),
  });


  // Fetch PTW Supervision Records
  const { data: ptwSupervisionRecords = [], isLoading: isLoadingSupervision, error: supervisionError } = useQuery<PtwSupervisionRecord[]>({
    queryKey: [PTW_SUPERVISION_RECORDS_COLLECTION, user?.uid],
    queryFn: async () => {
        if (!user?.uid) return [];
        const q = query(collection(db, PTW_SUPERVISION_RECORDS_COLLECTION), where("userId", "==", user.uid));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(docSnap => {
            const data = docSnap.data();
            return {
                id: docSnap.id,
                ...data,
                supervisionDate: toIso(data.supervisionDate),
            } as PtwSupervisionRecord;
        });
    },
    enabled: !!user?.uid && recordView === "ptws",
  });


  // Contractor Deletion Mutation
 const deleteContractorMutation = useMutation({
    mutationFn: async (contractorId: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");

      const contractorToDelete = contractors.find(c => c.id === contractorId);
      if (!contractorToDelete) throw new Error("Contractor not found.");

      if (ptws.some(ptw => ptw.contractorId === contractorId) || jobCards.some(jc => jc.contractorId === contractorId)) {
        throw new Error("Cannot delete: Contractor is associated with existing Permits to Work or Job Cards.");
      }

      if (contractorToDelete.documents && contractorToDelete.documents.length > 0) {
        const deletePromises = contractorToDelete.documents
          .filter(doc => doc.filePath)
          .map(doc => deleteContractorDocumentFile(doc.filePath!));
        await Promise.all(deletePromises);
      }

      await deleteDoc(doc(db, CONTRACTORS_COLLECTION, contractorId));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CONTRACTORS_COLLECTION, user?.uid] });
      toast({ title: "Contractor Deleted" });
    },
    onError: (e: Error) => {
        const userFriendlyMessage = e.message.includes("associated with existing") 
            ? e.message
            : "An unexpected error occurred. Please try again.";
        toast({ title: "Error Deleting Contractor", description: userFriendlyMessage, variant: "destructive" });
    },
  });

  // PTW Deletion Mutation
  const deletePtwMutation = useMutation({
    mutationFn: async (ptwId: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      // Check if PTW has supervision records
      if (ptwSupervisionRecords.some(sr => sr.ptwId === ptwId)) {
        throw new Error("Cannot delete: This PTW has associated supervision records. Please delete them first.");
      }
      await deleteDoc(doc(db, PTWS_COLLECTION, ptwId));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PTWS_COLLECTION, user?.uid] });
      toast({ title: "Permit Deleted" });
    },
    onError: (e: Error) => {
        const userFriendlyMessage = e.message.includes("associated supervision records")
            ? e.message
            : "An unexpected error occurred. Please try again.";
        toast({ title: "Error Deleting PTW", description: userFriendlyMessage, variant: "destructive" });
    },
  });

  // Job Card Deletion Mutation
  const deleteJobCardMutation = useMutation({
    mutationFn: async (jobCardId: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      await deleteDoc(doc(db, JOB_CARDS_COLLECTION, jobCardId));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [JOB_CARDS_COLLECTION, user?.uid] });
      queryClient.invalidateQueries({ queryKey: ["maintenance-work"] });
      toast({ title: "Job Card Deleted" });
    },
    onError: (e: Error) => {
      toast({ title: "Error Deleting Job Card", description: "An unexpected error occurred.", variant: "destructive" });
    },
  });


  const getContractorName = (contractorId: string) => !contractorId ? "Internal work" : contractors.find(c => c.id === contractorId)?.companyName || "Contractor unavailable";

  const filteredContractors = useMemo(() => {
    const lowercasedTerm = contractorSearchTerm.toLowerCase();
    return contractors.filter(c => (!contractorJobStatusFilter || (contractorJobStatusFilter === "unrecorded" ? !c.jobStatus : c.jobStatus === contractorJobStatusFilter)) && (
      c.companyName.toLowerCase().includes(lowercasedTerm) ||
      c.tradeOrService.toLowerCase().includes(lowercasedTerm) ||
      c.contactPerson.toLowerCase().includes(lowercasedTerm) ||
      jobStatusLabel(c.jobStatus).toLowerCase().includes(lowercasedTerm)
    ));
  }, [contractors, contractorSearchTerm, contractorJobStatusFilter]);

  const filteredPtws = useMemo(() => {
    if (!ptwSearchTerm) return ptws;
    const lowercasedTerm = ptwSearchTerm.toLowerCase();
    return ptws.filter(ptw =>
      ptw.ptwNumber.toLowerCase().includes(lowercasedTerm) ||
      ptw.workDescription.toLowerCase().includes(lowercasedTerm) ||
      getContractorName(ptw.contractorId).toLowerCase().includes(lowercasedTerm)
    );
  }, [ptws, ptwSearchTerm, contractors]);

  const filteredJobCards = useMemo(() => {
    if (!jobCardSearchTerm) return jobCards;
    const lowercasedTerm = jobCardSearchTerm.toLowerCase();
    return jobCards.filter(jc =>
      jc.jobCardNumber.toLowerCase().includes(lowercasedTerm) ||
      jc.jobDescription.toLowerCase().includes(lowercasedTerm) ||
      getContractorName(jc.contractorId).toLowerCase().includes(lowercasedTerm)
    );
  }, [jobCards, jobCardSearchTerm, getContractorName]);



  // Navigation Handlers
  const handleOpenNewContractorForm = () => canManage && router.push('/contractor-safety/contractors/new');
  const handleEditContractor = (contractorId: string) => canManage && router.push(`/contractor-safety/contractors/edit/${contractorId}`);
  const handleDeleteContractor = (contractorId: string) => deleteContractorMutation.mutate(contractorId);

  const handleOpenNewPtwForm = () => {
    if (!canManage) return;
    router.push('/permit-to-work/new');
  };
  const handleEditPtw = (ptwId: string) => canManage && router.push(`/permit-to-work/edit/${ptwId}`);
  const handleDeletePtw = (ptwId: string) => deletePtwMutation.mutate(ptwId);
  const handleManageSupervision = (ptwId: string) => router.push(`/permit-to-work/${ptwId}/supervision`);

  const handleOpenNewJobCardForm = () => {
    if (!canManage) return;
    router.push('/job-cards/new');
  };
  const handleEditJobCard = (jobCardId: string) => canManage && router.push(`/job-cards/edit/${jobCardId}`);
  const handleDeleteJobCard = (jobCardId: string) => deleteJobCardMutation.mutate(jobCardId);


  const getVettingStatusColor = (status: ContractorVettingStatus) => {
    switch (status) {
      case 'Approved': return 'text-green-600 dark:text-green-400';
      case 'Pending': return 'text-yellow-600 dark:text-yellow-400';
      case 'Rejected': return 'text-red-600 dark:text-red-400';
      case 'Requires Review': return 'text-orange-500 dark:text-orange-400';
      default: return 'text-muted-foreground';
    }
  };
  const getPtwStatusColor = (status: PtwStatus) => {
    switch (status) {
      case 'Approved':
      case 'Active': return 'text-green-600 dark:text-green-400';
      case 'Requested': return 'text-yellow-600 dark:text-yellow-400';
      case 'Closed': return 'text-gray-500 dark:text-gray-400';
      case 'Cancelled': 
      case 'Expired': return 'text-red-600 dark:text-red-400';
      default: return 'text-muted-foreground';
    }
  };
  const getJobCardStatusColor = (status: JobCardStatus) => {
    switch (status) {
      case 'Issued':
      case 'In Progress': return 'text-green-600 dark:text-green-400';
      case 'Draft': return 'text-yellow-600 dark:text-yellow-400';
      case 'Completed': return 'text-gray-500 dark:text-gray-400';
      case 'Cancelled': return 'text-red-600 dark:text-red-400';
      default: return 'text-muted-foreground';
    }
  };


  if (isLoadingContractors || (recordView === "ptws" && (isLoadingPtws || isLoadingSupervision)) || (recordView === "job-cards" && isLoadingJobCards) || (recordView === "contractors" && (isLoadingPtws || isLoadingJobCards))) {
    return (
      <div className="flex justify-center items-center h-screen">
        <PageLoadingSkeleton />
        <p className="ml-3 text-lg text-muted-foreground">Loading records.</p>
      </div>
    );
  }
  if ((!!recordView && contractorsError) || (recordView === "ptws" && (ptwsError || supervisionError)) || (recordView === "job-cards" && jobCardsError) || (recordView === "contractors" && (ptwsError || jobCardsError))) {
    return <div className="text-red-500 text-center py-10">Error loading data. Please try again later.</div>;
  }


  return (
    <TooltipProvider>
    <div className="space-y-8">
      {recordView === "ptws" && <LinkedRecordTarget category="permitsToWork" onOpen={record => setViewingPtw(record as unknown as PermitToWork)} />}
      {recordView === "contractors" && <LinkedRecordTarget category="contractors" onOpen={(record, mode) => { if (mode === "review" && canManage && record.userId === user?.uid) handleEditContractor(record.id); else setViewingContractor(record as unknown as Contractor); }} />}
      {recordView && <BackButton href={recordView === "contractors" ? "/contractor-safety" : "/dashboard"} label={recordView === "contractors" ? "Back to Contractor Safety" : "Back to dashboard"} />}
      <div className="space-y-2">
        <PageHeading className="font-headline flex items-center gap-2">
          {recordView ? ({"contractors": "Contractor Register", "job-cards": "Job Cards", "ptws": "Permit to Work"} as const)[recordView] : "Contractor Safety"}
        </PageHeading>
         <Alert variant="info" className="!mt-4">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Data Storage & Security</AlertTitle>
            <div className="text-xs text-muted-foreground">
                Manage contractor details, permits to work, and supporting documents.
                Uploaded documents are accessible only to their authorised owner.
            </div>
        </Alert>
      </div>

       {!recordView && (
<Card>
        <CardHeader>
          <CardTitle>Contractor Safety sections</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/training-competence/she-induction">SHE Induction</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/contractor-safety/contractors">Contractor Register</Link>
          </Button>
          <Button asChild variant="outline" size="sm"><Link href="/contractor-safety/onboarding">Contractor Onboarding</Link></Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/job-cards">Job Cards</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/permit-to-work">Permit to Work</Link>
          </Button>
        </CardContent>
      </Card>
      )}

      {(recordView === "ptws" || recordView === "job-cards") && <Card>
        <CardHeader><CardTitle>{recordView === "ptws" ? "Permit to Work sections" : "Job Cards sections"}</CardTitle><CardDescription>Manage internal work or associate records with a contractor.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/contractor-safety">Contractor Safety</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href={recordView === "ptws" ? "/job-cards" : "/permit-to-work"}>{recordView === "ptws" ? "Job Cards" : "Permit to Work"}</Link></Button>
        </CardContent>
      </Card>}
      {/* Online Safety Induction Section */}
      {!recordView && <Card id="online-induction">
        <CardHeader>
            <CardTitle className="flex items-center gap-2"><GraduationCap className="h-6 w-6 text-primary"/>Online Safety Induction</CardTitle>
            <CardDescription>Book a scheduled SHE induction under Training &amp; Competence. Previous contractor induction quizzes and records remain available.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
            <Button onClick={() => router.push('/training-competence/she-induction')}>
                Book SHE induction
            </Button>
            <Button variant="outline" onClick={() => router.push('/contractor-safety/induction')}>Previous contractor induction records</Button>
            <Tooltip>
                <TooltipTrigger asChild>
                    <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                        <Button variant="outline" onClick={() => canManage && router.push('/contractor-safety/induction-settings')} disabled={!canManage}>
                            <Settings className="mr-2 h-4 w-4" /> Legacy induction setup
                        </Button>
                    </div>
                </TooltipTrigger>
                {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
            </Tooltip>
        </CardContent>
      </Card>}


      {/* Contractor Management Section */}
      {recordView === "contractors" && (
<Card id="contractor-register">
        <CardHeader className="flex min-w-0 flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
                <CardTitle className="flex items-center gap-2"><Users className="h-6 w-6 text-primary"/>Contractor Register</CardTitle>

            </div>
            <div className="flex min-w-0 w-full flex-col flex-wrap gap-3 sm:w-auto sm:flex-row">
                <div className="relative w-full sm:w-auto">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search contractors" aria-label="Search contractors"
                        type="search"

                        className="pl-8 w-full sm:w-[250px]"
                        value={contractorSearchTerm}
                        onChange={(e) => setContractorSearchTerm(e.target.value)}
                    />
                </div>
                <label className="grid min-w-0 gap-1 text-xs">Job status filter<select aria-label="Filter contractor job status" className="min-h-12 w-full min-w-0 rounded-lg bg-background px-3 py-2 text-base text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-52" value={contractorJobStatusFilter} onChange={e => setContractorJobStatusFilter(e.target.value)}><option value="">All job statuses</option>{contractorJobStatuses.map(status => <option key={status}>{status}</option>)}<option value="unrecorded">Status not recorded</option></select></label>
                 <Tooltip>
                    <TooltipTrigger asChild>
                        <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                            <Button onClick={handleOpenNewContractorForm} disabled={!canManage} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                                <PlusCircle className="mr-2 h-4 w-4" /> Add New Contractor
                            </Button>
                        </div>
                    </TooltipTrigger>
                    {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                 </Tooltip>
            </div>
        </CardHeader>
        <CardContent>
            {filteredContractors.length === 0 ? (
                <div className="py-4 text-center">{contractorSearchTerm || contractorJobStatusFilter ? <Button variant="outline" onClick={() => { setContractorSearchTerm(""); setContractorJobStatusFilter(""); }}>Clear filters</Button> : <Button onClick={handleOpenNewContractorForm} disabled={!canManage}>Add contractor</Button>}</div>
            ) : (
                <ScrollArea className="max-h-[400px] pr-3">
                    <div className="space-y-3">
                        {filteredContractors.map(contractor => (
                            <Card key={contractor.id} className="p-4 shadow-card">
                                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                        <h4 className="font-semibold text-lg">{contractor.companyName}</h4>
                                        <p className="text-sm text-muted-foreground">Trade: {contractor.tradeOrService}</p>
                                        <p className="text-xs text-muted-foreground">Contact: {contractor.contactPerson}</p>
                                        <p className="mt-2 text-sm">Job status: <strong className="text-foreground">{jobStatusLabel(contractor.jobStatus)}</strong></p>
                                    </div>
                                    <div className="flex w-full min-w-0 flex-wrap gap-2 self-start sm:w-auto sm:self-center sm:justify-end">
                                        <Button variant="outline" size="sm" onClick={() => setViewingContractor(contractor)}><Eye className="mr-1 h-3 w-3" /> View</Button>
                                        <Button asChild variant="outline" size="sm" className="w-full min-w-0 max-w-full whitespace-normal sm:w-auto"><Link href={onboardingHref(contractor.id)}>{canManage ? "Manage onboarding / job" : "View onboarding / job"}</Link></Button>
                                        <Tooltip>
                                            <TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditContractor(contractor.id)} disabled={!canManage}><Edit2 className="mr-1 h-3 w-3" /> Edit</Button></div></TooltipTrigger>
                                            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                                        </Tooltip>
                                        <AlertDialog>
                                        <Tooltip>
                                            <TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || deleteContractorMutation.isPending}><Trash2 className="mr-1 h-3 w-3" /> Delete</Button></AlertDialogTrigger></div></TooltipTrigger>
                                            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                                        </Tooltip>
                                            <AlertDialogContent>
                                                <AlertDialogHeader><AlertDialogTitle>Delete Contractor?</AlertDialogTitle>
                                                <AlertDialogDescription>Are you sure you want to delete {contractor.companyName}? This will also delete associated documents from storage. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                                                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteContractor(contractor.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                                <Separator className="my-2" />
                                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                    <p>Vetting: <span className={`font-semibold ${getVettingStatusColor(contractor.vettingStatus)}`}>{contractor.vettingStatus}</span></p>
                                    <p>Induction: <span className={contractor.inductionCompleted ? "text-green-600 font-semibold" : "text-red-600 font-semibold"}>{contractor.inductionCompleted ? "Completed" : "Pending"}</span></p>
                                    <p>Documents: <span className="font-semibold">{(contractor.documents || []).length}</span></p>
                                </div>
                            </Card>
                        ))}
                    </div>
                </ScrollArea>
            )}
        </CardContent>
      </Card>
      )}

      {viewingContractor && (
        <ContractorDetailsDialog contractor={viewingContractor} onClose={() => setViewingContractor(null)} />
      )}

      {/* Job Card Section */}
      {recordView === "job-cards" && (
<Card id="job-cards">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle className="flex items-center gap-2"><ClipboardCheck className="h-6 w-6 text-indigo-500"/>Job Cards</CardTitle>

            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-auto">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search job cards" aria-label="Search job cards"
                        type="search"

                        className="pl-8 w-full sm:w-[250px]"
                        value={jobCardSearchTerm}
                        onChange={(e) => setJobCardSearchTerm(e.target.value)}
                    />
                </div>
                 <Tooltip>
                    <TooltipTrigger asChild>
                        <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                           <Button onClick={handleOpenNewJobCardForm} className="bg-primary hover:bg-primary/90 text-primary-foreground" disabled={!canManage}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Create New Job Card
                           </Button>
                        </div>
                    </TooltipTrigger>
                    {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                 </Tooltip>
            </div>
        </CardHeader>
        <CardContent>
          {filteredJobCards.length === 0 && (
              <div className="py-4 text-center">{jobCardSearchTerm ? <Button variant="outline" onClick={() => setJobCardSearchTerm("")}>Clear search</Button> : <Button onClick={handleOpenNewJobCardForm} disabled={!canManage}>Create job card</Button>}</div>
          )}
          {filteredJobCards.length > 0 && (
              <ScrollArea className="max-h-[400px] pr-3">
                  <div className="space-y-3">
                      {filteredJobCards.map(jc => (
                          <Card key={jc.id} className="p-4 shadow-card">
                              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                      <h4 className="font-semibold text-lg">Job Card #: {jc.jobCardNumber}</h4>
                                      <p className="text-sm text-muted-foreground">For: {getContractorName(jc.contractorId)}</p>
                                      <p className="text-xs text-muted-foreground truncate max-w-md">Job: {jc.jobDescription}</p>
                                  </div>
                                   <div className="flex flex-wrap gap-2 self-start sm:self-center shrink-0">
                                      <Button variant="outline" size="sm" onClick={() => setViewingJobCard(jc)}><Eye className="mr-1 h-3 w-3" /> View</Button>
                                       <Tooltip>
                                            <TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditJobCard(jc.id)} disabled={!canManage}><Edit2 className="mr-1 h-3 w-3" /> Edit</Button></div></TooltipTrigger>
                                            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                                        </Tooltip>
                                      <AlertDialog>
                                        <Tooltip>
                                            <TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || deleteJobCardMutation.isPending}><Trash2 className="mr-1 h-3 w-3" /> Delete</Button></AlertDialogTrigger></div></TooltipTrigger>
                                            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                                        </Tooltip>
                                          <AlertDialogContent>
                                              <AlertDialogHeader><AlertDialogTitle>Delete Job Card?</AlertDialogTitle>
                                              <AlertDialogDescription>Are you sure you want to delete Job Card #{jc.jobCardNumber}? This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                                              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteJobCard(jc.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                          </AlertDialogContent>
                                      </AlertDialog>
                                  </div>
                              </div>
                              <Separator className="my-2" />
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                  <p>Status: <span className={`font-semibold ${getJobCardStatusColor(jc.status)}`}>{jc.status}</span></p>
                                  <p>Location: {jc.location}</p>
                                  <p>Work Date: {format(parseISO(jc.workDate), "PPP")}</p>
                              </div>
                          </Card>
                      ))}
                  </div>
              </ScrollArea>
          )}
        </CardContent>
      </Card>
      )}

      {viewingJobCard && (
        <JobCardDetailsDialog 
            jobCard={viewingJobCard} 
            contractorName={getContractorName(viewingJobCard.contractorId)} 
            onClose={() => setViewingJobCard(null)}
        />
      )}


      {/* Permit to Work (PTW) Section */}
      {recordView === "ptws" && (
<Card id="ptw-log">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle className="flex items-center gap-2"><FileText className="h-6 w-6 text-accent-foreground"/>Permit to Work (PTW) Log</CardTitle>

            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-auto">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search permits to work" aria-label="Search permits to work"
                        type="search"

                        className="pl-8 w-full sm:w-[250px]"
                        value={ptwSearchTerm}
                        onChange={(e) => setPtwSearchTerm(e.target.value)}
                    />
                </div>
                 <Tooltip>
                    <TooltipTrigger asChild>
                        <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                           <Button onClick={handleOpenNewPtwForm} className="bg-primary hover:bg-primary/90 text-primary-foreground" disabled={!canManage}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Create New PTW
                           </Button>
                        </div>
                    </TooltipTrigger>
                    {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                 </Tooltip>
            </div>
        </CardHeader>
        <CardContent>
            {filteredPtws.length === 0 && (
                <div className="py-4 text-center">{ptwSearchTerm ? <Button variant="outline" onClick={() => setPtwSearchTerm("")}>Clear search</Button> : <Button onClick={handleOpenNewPtwForm} disabled={!canManage}>Create permit to work</Button>}</div>
            )}
            {filteredPtws.length > 0 && (
                <ScrollArea className="max-h-[400px] pr-3">
                    <div className="space-y-3">
                        {filteredPtws.map(ptw => {
                          const supervisionCount = ptwSupervisionRecords.filter(sr => sr.ptwId === ptw.id).length;
                          return (
                            <Card key={ptw.id} className="p-4 shadow-card">
                                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                        <h4 className="font-semibold text-lg">PTW #: {ptw.ptwNumber}</h4>
                                        <p className="text-sm text-muted-foreground">For: {getContractorName(ptw.contractorId)}</p>
                                        <p className="text-xs text-muted-foreground truncate max-w-md">Work: {ptw.workDescription}</p>
                                    </div>
                                     <div className="flex flex-wrap gap-2 self-start sm:self-center shrink-0">
                                        <Button variant="outline" size="sm" onClick={() => setViewingPtw(ptw)}><Eye className="mr-1 h-3 w-3" /> View PTW</Button>
                                        <Button variant="outline" size="sm" onClick={() => handleManageSupervision(ptw.id)}>
                                            <Search className="mr-1 h-3 w-3" /> Supervision ({supervisionCount})
                                        </Button>
                                        <Tooltip>
                                            <TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditPtw(ptw.id)} disabled={!canManage}><Edit2 className="mr-1 h-3 w-3" /> Edit PTW</Button></div></TooltipTrigger>
                                            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                                        </Tooltip>
                                        <AlertDialog>
                                            <Tooltip>
                                                <TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || deletePtwMutation.isPending}><Trash2 className="mr-1 h-3 w-3" /> Delete PTW</Button></AlertDialogTrigger></div></TooltipTrigger>
                                                {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                                            </Tooltip>
                                            <AlertDialogContent>
                                                <AlertDialogHeader><AlertDialogTitle>Delete PTW?</AlertDialogTitle>
                                                <AlertDialogDescription>Are you sure you want to delete PTW #{ptw.ptwNumber}? This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                                                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeletePtw(ptw.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                                <Separator className="my-2" />
                                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                    <p>Status: <span className={`font-semibold ${getPtwStatusColor(ptw.status)}`}>{ptw.status}</span></p>
                                    <p>Location: {ptw.location}</p>
                                    <p>Valid: {format(parseISO(ptw.startDate), "Pp")} to {format(parseISO(ptw.endDate), "Pp")}</p>
                                </div>
                            </Card>
                          );
                        })}
                    </div>
                </ScrollArea>
            )}
        </CardContent>
      </Card>
      )}

       {viewingPtw && (
        <PtwDetailsDialog 
            ptw={viewingPtw} 
            contractorName={getContractorName(viewingPtw.contractorId)} 
            onClose={() => setViewingPtw(null)}
            supervisionRecordsCount={ptwSupervisionRecords.filter(sr => sr.ptwId === viewingPtw.id).length}
            onNavigateToSupervision={() => {
                handleManageSupervision(viewingPtw.id);
                setViewingPtw(null);
            }}
        />
      )}

      

    </div>
    </TooltipProvider>
  );
}

