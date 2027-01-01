"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { SearchField } from "@/components/ui/search-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { RecordName } from "@/components/ui/record-name";
import { RecordAction } from "@/components/ui/record-action";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { useState, useEffect, useMemo } from 'react';
import Image from "next/image";
import { useRouter } from 'next/navigation'; // Added
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
// Removed Dialog import
import { ScrollArea } from "@/components/ui/scroll-area";
import { Thermometer, ShieldCheck, Award, UserPlus, AlertTriangle, ClockIcon, ShieldAlert, FilePlus, HeartPulse } from "lucide-react";
import type { SimilarExposureGroup, IndustrialHygieneSample, MedicalTestRecord, WellnessProgram, MedicalTestWithCertStatus, MedicalTestPrefillData, IndustrialHygieneSampleAgent, MedicalTestRecordType } from "@/lib/types";
// Removed form imports: SegForm, IhSampleForm, MedicalTestForm, WellnessProgramForm
import { SegDetailsDialog } from '@/components/health-monitoring/seg-details-dialog';
import { IhSampleDetailsDialog } from '@/components/health-monitoring/ih-sample-details-dialog';
import { MedicalTestDetailsDialog } from '@/components/health-monitoring/medical-test-details-dialog';
import { WellnessProgramDetailsDialog } from '@/components/health-monitoring/wellness-program-details-dialog';
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid, differenceInDays, isBefore } from 'date-fns';

import { AlertDialog, AlertDialogTrigger } from "@/components/ui/alert-dialog";
// Removed agentToMedicalTestMap import as prefill button is removed for now
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, addDoc, doc, updateDoc, deleteDoc, Timestamp, orderBy } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from '@/lib/utils';

const SEGS_COLLECTION = 'similarExposureGroups';
const IH_SAMPLES_COLLECTION = 'industrialHygieneSamples';
const MEDICAL_TESTS_COLLECTION = 'medicalTestRecords';
const WELLNESS_PROGRAMS_COLLECTION = 'wellnessPrograms';
const CERT_EXPIRY_REMINDER_LEAD_DAYS = 30;

export default function HealthMonitoringPage({ recordView }: { recordView?: "segs" | "ih-samples" | "medical-tests" | "wellness-programs" }) {
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter(); // Initialize useRouter

  const [viewingSeg, setViewingSeg] = useState<SimilarExposureGroup | null>(null);
  const [viewingIhSample, setViewingIhSample] = useState<IndustrialHygieneSample | null>(null);
  const [viewingMedicalTest, setViewingMedicalTest] = useState<MedicalTestRecord | null>(null);
  const [viewingWellnessProgram, setViewingWellnessProgram] = useState<WellnessProgram | null>(null);
  const [segSearchTerm, setSegSearchTerm] = useRegisterValue("health-monitoring/page:segSearchTerm", "");
  const [ihSampleSearchTerm, setIhSampleSearchTerm] = useRegisterValue("health-monitoring/page:ihSampleSearchTerm", "");
  const [medicalTestSearchTerm, setMedicalTestSearchTerm] = useRegisterValue("health-monitoring/page:medicalTestSearchTerm", "");
  const [wellnessProgramSearchTerm, setWellnessProgramSearchTerm] = useRegisterValue("health-monitoring/page:wellnessProgramSearchTerm", "");

  const canManage = useMemo(() => (userProfile && ['admin', 'she_officer'].includes(userProfile.role)), [userProfile]);
  const disabledTooltipContent = "You do not have permission to perform this action.";


  // Fetch SEGs
  const { data: segs = [], isLoading: isLoadingSegs, error: segsError } = useQuery<SimilarExposureGroup[]>({
    queryKey: [SEGS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, SEGS_COLLECTION), where("userId", "==", user.uid), orderBy("name"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SimilarExposureGroup));
    },
    enabled: !!user?.uid,
  });

  // Fetch IH Samples
  const { data: ihSamples = [], isLoading: isLoadingIhSamples, error: ihSamplesError } = useQuery<IndustrialHygieneSample[]>({
    queryKey: [IH_SAMPLES_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, IH_SAMPLES_COLLECTION), where("userId", "==", user.uid), orderBy("sampleDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return { id: doc.id, ...data, sampleDate: toIso(data.sampleDate) } as IndustrialHygieneSample;
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch Medical Tests
  const { data: medicalTests = [], isLoading: isLoadingMedicalTests, error: medicalTestsError } = useQuery<MedicalTestRecord[]>({
    queryKey: [MEDICAL_TESTS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, MEDICAL_TESTS_COLLECTION), where("userId", "==", user.uid), orderBy("testDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, ...data, 
          testDate: toIso(data.testDate),
          certificateExpiryDate: data.certificateExpiryDate ? toIso(data.certificateExpiryDate) : null,
        } as MedicalTestRecord;
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch Wellness Programs
  const { data: wellnessPrograms = [], isLoading: isLoadingWellnessPrograms, error: wellnessProgramsError } = useQuery<WellnessProgram[]>({
    queryKey: [WELLNESS_PROGRAMS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, WELLNESS_PROGRAMS_COLLECTION), where("userId", "==", user.uid), orderBy("startDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, ...data, 
          startDate: toIso(data.startDate),
          endDate: data.endDate ? toIso(data.endDate) : undefined,
        } as WellnessProgram;
      });
    },
    enabled: !!user?.uid,
  });

  // Deletion Mutations
  const deleteSegMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      if (ihSamples.some(s => s.segId === id) || medicalTests.some(t => t.segId === id)) {
        throw new Error("Cannot delete: This SEG is linked to existing IH samples or medical tests.");
      }
      await deleteDoc(doc(db, SEGS_COLLECTION, id));
    },
    onSuccess: () => { queryClient.invalidateQueries({queryKey: [SEGS_COLLECTION, user?.uid]}); toast({title:"SEG Deleted"}); },
    onError: (e:Error) => {
        const userFriendlyMessage = e.message.includes("linked to existing") 
            ? e.message
            : "An unexpected error occurred. Please try again.";
        toast({title:"Error Deleting SEG", description: userFriendlyMessage, variant:"destructive", duration: 7000});
    },
  });

  const deleteIhSampleMutation = useMutation({
    mutationFn: (id: string) => deleteDoc(doc(db, IH_SAMPLES_COLLECTION, id)),
    onSuccess: () => { queryClient.invalidateQueries({queryKey: [IH_SAMPLES_COLLECTION, user?.uid]}); toast({title:"IH Sample Deleted"}); },
    onError: (e:Error) => toast({title:"Error Deleting IH Sample", description: "An unexpected error occurred. Please try again.", variant:"destructive"}),
  });

  const deleteMedicalTestMutation = useMutation({
    mutationFn: (id: string) => deleteDoc(doc(db, MEDICAL_TESTS_COLLECTION, id)),
    onSuccess: () => { queryClient.invalidateQueries({queryKey: [MEDICAL_TESTS_COLLECTION, user?.uid]}); toast({title:"Medical Test Deleted"});},
    onError: (e:Error) => toast({title:"Error Deleting Medical Test", description: "An unexpected error occurred. Please try again.", variant:"destructive"}),
  });

  const deleteWellnessProgramMutation = useMutation({
    mutationFn: (id: string) => deleteDoc(doc(db, WELLNESS_PROGRAMS_COLLECTION, id)),
    onSuccess: () => { queryClient.invalidateQueries({queryKey: [WELLNESS_PROGRAMS_COLLECTION, user?.uid]}); toast({title:"Wellness Program Deleted"});},
    onError: (e:Error) => toast({title:"Error Deleting Wellness Program", description: "An unexpected error occurred. Please try again.", variant:"destructive"}),
  });

  // Navigation Handlers
  const handleOpenNewSegForm = () => canManage && router.push('/health-monitoring/segs/new');
  const handleEditSeg = (seg: SimilarExposureGroup) => canManage && router.push(`/health-monitoring/segs/edit/${seg.id}`);
  const handleDeleteSeg = (id: string) => deleteSegMutation.mutate(id);

  const handleOpenNewIhSampleForm = () => canManage && router.push('/health-monitoring/ih-samples/new');
  const handleEditIhSample = (sample: IndustrialHygieneSample) => canManage && router.push(`/health-monitoring/ih-samples/edit/${sample.id}`);
  const handleDeleteIhSample = (id: string) => deleteIhSampleMutation.mutate(id);

  const handleOpenNewMedicalTestForm = () => canManage && router.push('/health-monitoring/medical-tests/new');
  const handleEditMedicalTest = (record: MedicalTestRecord) => canManage && router.push(`/health-monitoring/medical-tests/edit/${record.id}`);
  const handleDeleteMedicalTest = (id: string) => deleteMedicalTestMutation.mutate(id);

  const handleOpenNewWellnessProgramForm = () => canManage && router.push('/health-monitoring/wellness-programs/new');
  const handleEditWellnessProgram = (program: WellnessProgram) => canManage && router.push(`/health-monitoring/wellness-programs/edit/${program.id}`);
  const handleDeleteWellnessProgram = (id: string) => deleteWellnessProgramMutation.mutate(id);

  const getSegName = (segId?: string) => segs.find(s => s.id === segId)?.name || "N/A";

  const medicalTestsWithCertStatus = useMemo((): MedicalTestWithCertStatus[] => {
    return medicalTests.map(test => {
      let certificateStatus: MedicalTestWithCertStatus['certificateStatus'] = 'N/A';
      if (test.certificateExpiryDate && isValid(parseISO(test.certificateExpiryDate))) {
        const expiry = parseISO(test.certificateExpiryDate);
        const today = new Date(); today.setHours(0,0,0,0);
        if (isBefore(expiry, today)) certificateStatus = 'Expired';
        else if (differenceInDays(expiry, today) <= CERT_EXPIRY_REMINDER_LEAD_DAYS) certificateStatus = 'Expiring Soon';
        else certificateStatus = 'Valid';
      }
      return { ...test, certificateStatus };
    }).sort((a,b) => {
        const statusOrder = { 'Expired': 1, 'Expiring Soon': 2, 'Valid': 3, 'N/A': 4};
        const aStatusVal = statusOrder[a.certificateStatus || 'N/A'] || 5;
        const bStatusVal = statusOrder[b.certificateStatus || 'N/A'] || 5;
        if(aStatusVal !== bStatusVal) return aStatusVal - bStatusVal;
        if(a.certificateExpiryDate && b.certificateExpiryDate) return parseISO(a.certificateExpiryDate).getTime() - parseISO(b.certificateExpiryDate).getTime();
        return a.certificateExpiryDate ? -1 : (b.certificateExpiryDate ? 1 : (parseISO(b.testDate).getTime() - parseISO(a.testDate).getTime()));
    });
  }, [medicalTests]);

  const upcomingOrOverdueCerts = useMemo(() => medicalTestsWithCertStatus.filter(test => test.certificateStatus === 'Expired' || test.certificateStatus === 'Expiring Soon'), [medicalTestsWithCertStatus]);

  // Filtering Logic
  const filteredSegs = useMemo(() => segs.filter(seg => seg.name.toLowerCase().includes(segSearchTerm.toLowerCase())), [segs, segSearchTerm]);
  const filteredIhSamples = useMemo(() => ihSamples.filter(s => s.agent.toLowerCase().includes(ihSampleSearchTerm.toLowerCase()) || (s.employeeName && s.employeeName.toLowerCase().includes(ihSampleSearchTerm.toLowerCase())) || s.location.toLowerCase().includes(ihSampleSearchTerm.toLowerCase()) ), [ihSamples, ihSampleSearchTerm]);
  const filteredMedicalTests = useMemo(() => medicalTestsWithCertStatus.filter(t => t.employeeName.toLowerCase().includes(medicalTestSearchTerm.toLowerCase()) || t.testType.toLowerCase().includes(medicalTestSearchTerm.toLowerCase())), [medicalTestsWithCertStatus, medicalTestSearchTerm]);
  const filteredWellnessPrograms = useMemo(() => wellnessPrograms.filter(p => p.programName.toLowerCase().includes(wellnessProgramSearchTerm.toLowerCase())), [wellnessPrograms, wellnessProgramSearchTerm]);


  const getCertStatusStyling = (status?: MedicalTestWithCertStatus['certificateStatus']) => {
    if (!status || status === 'N/A') return { textClass: 'text-muted-foreground', bgClass: 'bg-muted/50' };
    switch (status) {
      case 'Expired': return { textClass: 'text-red-700 dark:text-red-400 font-bold', bgClass: 'bg-red-100 dark:bg-red-900/30' };
      case 'Expiring Soon': return { textClass: 'text-yellow-700 dark:text-yellow-400 font-semibold', bgClass: 'bg-yellow-100 dark:bg-yellow-900/30' };
      case 'Valid': return { textClass: 'text-green-700 dark:text-green-400', bgClass: 'bg-green-100 dark:bg-green-900/30' };
      default: return { textClass: 'text-muted-foreground', bgClass: 'bg-muted/50' };
    }
  };

  const isLoading = (!recordView || recordView === "segs" || recordView === "ih-samples") && isLoadingSegs
    || (!recordView || recordView === "ih-samples") && isLoadingIhSamples
    || (!recordView || recordView === "medical-tests") && isLoadingMedicalTests
    || (!recordView || recordView === "wellness-programs") && isLoadingWellnessPrograms;
  const anyError = ((!recordView || recordView === "segs" || recordView === "ih-samples") && segsError)
    || ((!recordView || recordView === "ih-samples") && ihSamplesError)
    || ((!recordView || recordView === "medical-tests") && medicalTestsError)
    || ((!recordView || recordView === "wellness-programs") && wellnessProgramsError);

  if (isLoading) return (<div className="flex justify-center items-center h-screen"><PageLoadingSkeleton /></div>);
  if (anyError) return <div role="alert" className="py-6 text-destructive">Health monitoring records could not be loaded. Refresh the page to try again.</div>;

  return (
    <TooltipProvider>
    <div className="space-y-8">
      {recordView && <BackButton href="/health-monitoring" label="Back to Health Monitoring" />}
      <div className="space-y-2">
        <PageHeading>
          {recordView ? ({"segs": "Similar Exposure Groups", "ih-samples": "Industrial Hygiene Sampling", "medical-tests": "Medical Test Records", "wellness-programs": "Wellness Programs"} as const)[recordView] : "Health Monitoring"}
        </PageHeading>
      </div>

       {!recordView && (
        <ModuleSections
          inline
          title="Health Monitoring sections"
          groups={[
            { title: "Occupational hygiene", links: [
              { label: "Similar Exposure Groups", href: "/health-monitoring/segs" },
              { label: "Industrial Hygiene Sampling", href: "/health-monitoring/ih-samples" },
            ] },
            { title: "Health surveillance", links: [
              { label: "Certificate Expiries", href: "#certificate-expiries" },
              { label: "Medical Tests", href: "/health-monitoring/medical-tests" },
              { label: "Wellness Programs", href: "/health-monitoring/wellness-programs" },
            ] },
          ]}
        />
      )}

      {!recordView && <section id="certificate-expiries" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header><h2 className="type-title">Certificate expiries</h2></header>
        <div>{upcomingOrOverdueCerts.length === 0 ? <p className="text-muted-foreground text-center py-4">No certificates currently due or overdue.</p> : (
            <ScrollArea className="max-h-[clamp(16rem,45dvh,28rem)]">
              <ul className="divide-y divide-border border-y border-border">
                {upcomingOrOverdueCerts.map(test => (
                  <li key={`due-cert-${test.id}`} className="flex min-w-0 flex-wrap items-start justify-between gap-3 py-3 [overflow-wrap:anywhere]">
                    <div className="min-w-0">
                      <h3 className="font-semibold"><RecordName onOpen={() => setViewingMedicalTest(test)}>{test.employeeName} - {test.testType}</RecordName></h3>
                      <p className="text-sm text-muted-foreground tabular-nums">Test date: {format(parseISO(test.testDate), "PPP")}</p>
                    </div>
                    <div className="space-y-1 sm:text-right">
                      <StatusBadge>{test.certificateStatus}</StatusBadge>
                      {test.certificateExpiryDate && <p className="text-sm text-muted-foreground tabular-nums">Expires: <time dateTime={test.certificateExpiryDate}>{format(parseISO(test.certificateExpiryDate), "PPP")}</time></p>}
                    </div>
                  </li>
                ))}
              </ul>
            </ScrollArea>
        )}</div>
      </section>}

      {recordView === "segs" && (
<section id="segs" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredSegs.length} {filteredSegs.length === 1 ? "exposure group" : "exposure groups"}</p>

            </div>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchField containerClassName="relative" placeholder="Search similar exposure groups" aria-label="Search similar exposure groups" className="w-full sm:w-[200px]" value={segSearchTerm} onChange={(e) => setSegSearchTerm(e.target.value)} />
                <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewSegForm} disabled={!canManage} className="w-full sm:w-auto"><UserPlus className="mr-2 h-4 w-4" />Add SEG</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </header>
        <div>{filteredSegs.length === 0 ? <p className="text-muted-foreground text-center py-4">{segSearchTerm ? "No matching SEGs found." : "No SEGs defined."}</p> : (<Table stacked aria-label="Similar exposure groups" scrollLabel="Similar exposure groups table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Exposure group</TableHead>
                  <TableHead scope="col">Description</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSegs.map(seg => (<TableRow key={seg.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingSeg(seg)}>{seg.name}</RecordName></th>
                      <TableCell mobileLabel="Description" className="min-w-28 align-top [overflow-wrap:anywhere]">{seg.description || "No description"}</TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + seg.name} onClick={() => handleEditSeg(seg)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + seg.name} disabled={!canManage || (deleteSegMutation.isPending && deleteSegMutation.variables === seg.id)} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><DeleteConfirmation title="Delete SEG?" onConfirm={() => handleDeleteSeg(seg.id)}>Delete "{seg.name}"?</DeleteConfirmation></AlertDialog>
                      </div></TableCell>
                    </TableRow>))}
              </TableBody>
            </Table>)}</div>
      </section>
      )}
      {viewingSeg && <SegDetailsDialog seg={viewingSeg} onClose={() => setViewingSeg(null)} />}

      {recordView === "ih-samples" && (
<section id="ih-sampling" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredIhSamples.length} {filteredIhSamples.length === 1 ? "sample" : "samples"}</p>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchField containerClassName="relative" placeholder="Search industrial hygiene samples" aria-label="Search industrial hygiene samples" className="w-full sm:w-[200px]" value={ihSampleSearchTerm} onChange={(e) => setIhSampleSearchTerm(e.target.value)} />
                <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewIhSampleForm} disabled={!canManage} className="w-full sm:w-auto"><FilePlus className="mr-2 h-4 w-4" />Log IH Sample</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </header>
        <div>{filteredIhSamples.length === 0 ? <p className="text-muted-foreground text-center py-4">{ihSampleSearchTerm ? "No matching samples found." : "No IH samples logged."}</p> : (<Table stacked aria-label="Industrial hygiene samples" scrollLabel="Industrial hygiene samples table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Agent and sample date</TableHead>
                  <TableHead scope="col">Exposure and limits</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredIhSamples.map(sample => (<TableRow key={sample.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingIhSample(sample)}>{sample.agent}{sample.specificAgentName ? ` (${sample.specificAgentName})` : ''} - {format(parseISO(sample.sampleDate), "PPP")}</RecordName></th>
                      <TableCell mobileLabel="Exposure and limits" className="min-w-28 align-top [overflow-wrap:anywhere]"><p className="text-xs text-muted-foreground">Level: {sample.exposureLevel} {sample.units} {sample.oel !== undefined && `(OEL: ${sample.oel} ${sample.oelUnits || sample.units})`} | SEG: {getSegName(sample.segId)}</p>{sample.oel !== undefined && sample.exposureLevel > sample.oel && <p className="text-xs font-bold text-red-500 flex items-center gap-1"><AlertTriangle className="h-3 w-3"/>EXPOSURE EXCEEDS OEL!</p>}</TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + (sample.specificAgentName || sample.agent)} onClick={() => handleEditIhSample(sample)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + (sample.specificAgentName || sample.agent)} disabled={!canManage || (deleteIhSampleMutation.isPending && deleteIhSampleMutation.variables === sample.id)} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><DeleteConfirmation title="Delete IH Sample?" onConfirm={() => handleDeleteIhSample(sample.id)}>Confirm deletion of this record.</DeleteConfirmation></AlertDialog>
                      </div></TableCell>
                    </TableRow>))}
              </TableBody>
            </Table>)}</div>
      </section>
      )}
      {viewingIhSample && <IhSampleDetailsDialog sample={viewingIhSample} segName={getSegName(viewingIhSample.segId)} onClose={() => setViewingIhSample(null)} />}

      {recordView === "medical-tests" && (
<section id="medical-tests" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredMedicalTests.length} {filteredMedicalTests.length === 1 ? "record" : "records"}</p>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchField containerClassName="relative" placeholder="Search medical test records" aria-label="Search medical test records" className="w-full sm:w-[200px]" value={medicalTestSearchTerm} onChange={(e) => setMedicalTestSearchTerm(e.target.value)} />
                <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewMedicalTestForm} disabled={!canManage} className="bg-primary hover:bg-primary/90 text-primary-foreground"><FilePlus className="mr-2 h-4 w-4" />Log Medical Record</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </header>
        <div>{filteredMedicalTests.length === 0 ? <p className="text-muted-foreground text-center py-4">{medicalTestSearchTerm ? "No matching records found." : "No medical records logged."}</p> : (<Table stacked aria-label="Medical tests" scrollLabel="Medical tests table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Employee and test</TableHead>
                  <TableHead scope="col">Fitness and certificate status</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMedicalTests.map(test => { const { textClass, bgClass } = getCertStatusStyling(test.certificateStatus); return (<TableRow key={test.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingMedicalTest(test)}>{test.employeeName} - {test.testType}{test.specificTestName ? ` (${test.specificTestName})` : ''}</RecordName></th>
                      <TableCell mobileLabel="Fitness and certificate status" className="min-w-28 align-top [overflow-wrap:anywhere]"><p className="text-xs text-muted-foreground">Date: {format(parseISO(test.testDate), "PPP")} | Fit: {test.isFitForWork === undefined ? 'N/A' : test.isFitForWork ? 'Yes' : 'No'}</p>{test.certificateExpiryDate && (<p className={`text-xs flex items-center gap-1 ${textClass}`}><ClockIcon className="h-3 w-3"/>Cert. Expiry: {format(parseISO(test.certificateExpiryDate), "PPP")} {test.certificateStatus && test.certificateStatus !== 'N/A' && <StatusBadge>{test.certificateStatus ?? 'N/A'}</StatusBadge>}</p>)}{test.followUpRequired && <p className="text-xs text-yellow-600 font-semibold flex items-center gap-1"><AlertTriangle className="h-3 w-3"/>Follow-up Required</p>}</TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + test.employeeName} onClick={() => handleEditMedicalTest(test)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + test.employeeName} disabled={!canManage || (deleteMedicalTestMutation.isPending && deleteMedicalTestMutation.variables === test.id)} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><DeleteConfirmation title="Delete Medical Test Record?" onConfirm={() => handleDeleteMedicalTest(test.id)}>Confirm deletion of this record.</DeleteConfirmation></AlertDialog>
                      </div></TableCell>
                    </TableRow>)})}
              </TableBody>
            </Table>)}</div>
      </section>
      )}
      {viewingMedicalTest && <MedicalTestDetailsDialog record={viewingMedicalTest} segName={getSegName(viewingMedicalTest.segId)} onClose={() => setViewingMedicalTest(null)} />}

      {recordView === "wellness-programs" && (
<section id="wellness-programs" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredWellnessPrograms.length} {filteredWellnessPrograms.length === 1 ? "program" : "programs"}</p>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchField containerClassName="relative" placeholder="Search wellness programs" aria-label="Search wellness programs" className="w-full sm:w-[200px]" value={wellnessProgramSearchTerm} onChange={(e) => setWellnessProgramSearchTerm(e.target.value)} />
                <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewWellnessProgramForm} disabled={!canManage} className="bg-primary hover:bg-primary/90 text-primary-foreground"><Award className="mr-2 h-4 w-4" />Add Program</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </header>
        <div>{filteredWellnessPrograms.length === 0 ? <p className="text-muted-foreground text-center py-4">{wellnessProgramSearchTerm ? "No matching programs found." : "No wellness programs defined."}</p> : (<Table stacked aria-label="Wellness programs" scrollLabel="Wellness programs table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Program</TableHead>
                  <TableHead scope="col">Start date</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredWellnessPrograms.map(program => (<TableRow key={program.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingWellnessProgram(program)}>{program.programName}</RecordName></th>
                      <TableCell mobileLabel="Start date" className="min-w-28 align-top [overflow-wrap:anywhere]">{format(parseISO(program.startDate), "PPP")}</TableCell>
                      <TableCell mobileLabel="Status" className="min-w-28 align-top [overflow-wrap:anywhere]">{program.status}</TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + program.programName} onClick={() => handleEditWellnessProgram(program)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + program.programName} disabled={!canManage || (deleteWellnessProgramMutation.isPending && deleteWellnessProgramMutation.variables === program.id)} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><DeleteConfirmation title="Delete Wellness Program?" onConfirm={() => handleDeleteWellnessProgram(program.id)}>Delete "{program.programName}"?</DeleteConfirmation></AlertDialog>
                      </div></TableCell>
                    </TableRow>))}
              </TableBody>
            </Table>)}</div>
      </section>
      )}
      {viewingWellnessProgram && <WellnessProgramDetailsDialog program={viewingWellnessProgram} onClose={() => setViewingWellnessProgram(null)} />}
    </div>
    </TooltipProvider>
  );
}

