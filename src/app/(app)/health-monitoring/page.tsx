
"use client";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { useState, useEffect, useMemo } from 'react';
import Image from "next/image";
import { useRouter } from 'next/navigation'; // Added
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
// Removed Dialog import
import { ScrollArea } from "@/components/ui/scroll-area";
import { Edit2, Trash2, Eye, Users, Thermometer, ShieldCheck, Award, UserPlus, FlaskConical, ClipboardPlus, Users2Icon, AlertTriangle, CalendarClock, ClockIcon, ShieldAlert, FilePlus, HeartPulse, Search } from "lucide-react";
import type { SimilarExposureGroup, IndustrialHygieneSample, MedicalTestRecord, WellnessProgram, MedicalTestWithCertStatus, MedicalTestPrefillData, IndustrialHygieneSampleAgent, MedicalTestRecordType } from "@/lib/types";
// Removed form imports: SegForm, IhSampleForm, MedicalTestForm, WellnessProgramForm
import { SegDetailsDialog } from '@/components/health-monitoring/seg-details-dialog';
import { IhSampleDetailsDialog } from '@/components/health-monitoring/ih-sample-details-dialog';
import { MedicalTestDetailsDialog } from '@/components/health-monitoring/medical-test-details-dialog';
import { WellnessProgramDetailsDialog } from '@/components/health-monitoring/wellness-program-details-dialog';
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid, differenceInDays, isBefore } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
// Removed agentToMedicalTestMap import as prefill button is removed for now
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, addDoc, doc, updateDoc, deleteDoc, Timestamp, orderBy } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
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
  const [segSearchTerm, setSegSearchTerm] = useState("");
  const [ihSampleSearchTerm, setIhSampleSearchTerm] = useState("");
  const [medicalTestSearchTerm, setMedicalTestSearchTerm] = useState("");
  const [wellnessProgramSearchTerm, setWellnessProgramSearchTerm] = useState("");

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
  if (anyError) return <div className="text-red-500 text-center py-10">Error loading data. Please try again later.</div>;

  return (
    <TooltipProvider>
    <div className="space-y-8">
      {recordView && <Button asChild variant="outline"><Link href="/health-monitoring">Back to Health Monitoring</Link></Button>}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2">
          <HeartPulse className="h-8 w-8"/> {recordView ? ({"segs": "Similar Exposure Groups", "ih-samples": "Industrial Hygiene Sampling", "medical-tests": "Medical Test Records", "wellness-programs": "Wellness Programs"} as const)[recordView] : "Proactive Health Management"}
        </h1>
      </div>

       {!recordView && (
<Card>
        <CardHeader>
          <CardTitle>Quick Access</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="#certificate-expiries">Certificate Expiries</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/health-monitoring/segs">Similar Exposure Groups</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/health-monitoring/ih-samples">IH Sampling</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/health-monitoring/medical-tests">Medical Tests</Link>
          </Button>
           <Button asChild variant="outline" size="sm">
            <Link href="/health-monitoring/wellness-programs">Wellness Programs</Link>
          </Button>
        </CardContent>
      </Card>
      )}
      
      {!recordView && <Separator/>}

      {!recordView && <Card id="certificate-expiries">
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="h-6 w-6 text-orange-500"/>Upcoming/Overdue Certificate Expiries</CardTitle><CardDescription>Medical test certificates requiring attention.</CardDescription></CardHeader>
        <CardContent>{upcomingOrOverdueCerts.length === 0 ? <p className="text-muted-foreground text-center py-4">No certificates currently due or overdue.</p> : (
            <ScrollArea className="max-h-[300px] pr-3"><div className="space-y-3">{upcomingOrOverdueCerts.map(test => { const { textClass } = getCertStatusStyling(test.certificateStatus); return (
              <Card key={`due-cert-${test.id}`} className={`p-3 shadow-sm border-l-4 ${test.certificateStatus === 'Expired' ? 'border-red-500' : 'border-yellow-500'}`}><div className="flex flex-col sm:flex-row justify-between items-start"><div className="mb-1 sm:mb-0"><h4 className="font-semibold text-md">{test.employeeName} - {test.testType}</h4><p className={`text-xs font-semibold ${textClass}`}>Status: {test.certificateStatus}{test.certificateExpiryDate && ` (Expires: ${format(parseISO(test.certificateExpiryDate), "PPP")})`}</p><p className="text-xs text-muted-foreground">Test Date: {format(parseISO(test.testDate), "PPP")}</p></div><Button variant="outline" size="sm" onClick={() => setViewingMedicalTest(test)}>View Record</Button></div></Card>
            )})}</div></ScrollArea>
        )}</CardContent>
      </Card>}
      {!recordView && <Separator/>}

      {recordView === "segs" && (
<Card id="segs">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle className="flex items-center gap-2"><Users className="h-6 w-6 text-primary"/>Similar Exposure Groups (SEGs)</CardTitle>
                <CardDescription>Define and manage groups of employees with similar exposure profiles.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
                <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search similar exposure groups" type="search" className="pl-8 w-full sm:w-[200px]" value={segSearchTerm} onChange={(e) => setSegSearchTerm(e.target.value)} /></div>
                <Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewSegForm} disabled={!canManage} className="bg-primary hover:bg-primary/90"><UserPlus className="mr-2 h-4 w-4" />Add SEG</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </CardHeader>
        <CardContent>{filteredSegs.length === 0 ? <p className="text-muted-foreground text-center py-4">{segSearchTerm ? "No matching SEGs found." : "No SEGs defined."}</p> : (<ScrollArea className="max-h-[300px] pr-3"><div className="space-y-3">{filteredSegs.map(seg => (<Card key={seg.id} className="p-3 shadow-card"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{seg.name}</h4><p className="text-xs text-muted-foreground truncate max-w-md">{seg.description || "No description"}</p></div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingSeg(seg)} aria-label="View exposure group"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditSeg(seg)} disabled={!canManage} aria-label="Edit exposure group"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deleteSegMutation.isPending && deleteSegMutation.variables === seg.id)} aria-label="Delete exposure group"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete SEG?</AlertDialogTitle><AlertDialogDescription>Delete "{seg.name}"?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteSeg(seg.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>))}</div></ScrollArea>)}</CardContent>
      </Card>
      )}
      {viewingSeg && <SegDetailsDialog seg={viewingSeg} onClose={() => setViewingSeg(null)} />}
      {!recordView && <Separator/>}

      {recordView === "ih-samples" && (
<Card id="ih-sampling">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><CardTitle className="flex items-center gap-2"><FlaskConical className="h-6 w-6 text-accent"/>Industrial Hygiene Sampling</CardTitle><CardDescription>Log and track exposure monitoring data.</CardDescription></div>
            <div className="flex items-center gap-2">
                <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search industrial hygiene samples" type="search" className="pl-8 w-full sm:w-[200px]" value={ihSampleSearchTerm} onChange={(e) => setIhSampleSearchTerm(e.target.value)} /></div>
                <Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewIhSampleForm} disabled={!canManage} className="bg-primary hover:bg-primary/90"><FilePlus className="mr-2 h-4 w-4" />Log IH Sample</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </CardHeader>
        <CardContent>{filteredIhSamples.length === 0 ? <p className="text-muted-foreground text-center py-4">{ihSampleSearchTerm ? "No matching samples found." : "No IH samples logged."}</p> : (<ScrollArea className="max-h-[400px] pr-3"><div className="space-y-3">{filteredIhSamples.map(sample => (<Card key={sample.id} className={`p-3 shadow-sm ${sample.oel !== undefined && sample.exposureLevel > sample.oel ? 'border-l-4 border-red-500' : ''}`}><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{sample.agent}{sample.specificAgentName ? ` (${sample.specificAgentName})` : ''} - {format(parseISO(sample.sampleDate), "PPP")}</h4><p className="text-xs text-muted-foreground">Level: {sample.exposureLevel} {sample.units} {sample.oel !== undefined && `(OEL: ${sample.oel} ${sample.oelUnits || sample.units})`} | SEG: {getSegName(sample.segId)}</p>{sample.oel !== undefined && sample.exposureLevel > sample.oel && <p className="text-xs font-bold text-red-500 flex items-center gap-1"><AlertTriangle className="h-3 w-3"/>EXPOSURE EXCEEDS OEL!</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingIhSample(sample)} aria-label="View industrial hygiene sample"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditIhSample(sample)} disabled={!canManage} aria-label="Edit industrial hygiene sample"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deleteIhSampleMutation.isPending && deleteIhSampleMutation.variables === sample.id)} aria-label="Delete industrial hygiene sample"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete IH Sample?</AlertDialogTitle></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteIhSample(sample.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>))}</div></ScrollArea>)}</CardContent>
      </Card>
      )}
      {viewingIhSample && <IhSampleDetailsDialog sample={viewingIhSample} segName={getSegName(viewingIhSample.segId)} onClose={() => setViewingIhSample(null)} />}
      {!recordView && <Separator/>}

      {recordView === "medical-tests" && (
<Card id="medical-tests">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><CardTitle className="flex items-center gap-2"><ClipboardPlus className="h-6 w-6 text-blue-500"/>Medical Test & Screening Records</CardTitle><CardDescription>Track employee medical tests and certificate expiries.</CardDescription></div>
            <div className="flex items-center gap-2">
                <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search medical test records" type="search" className="pl-8 w-full sm:w-[200px]" value={medicalTestSearchTerm} onChange={(e) => setMedicalTestSearchTerm(e.target.value)} /></div>
                <Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewMedicalTestForm} disabled={!canManage} className="bg-primary hover:bg-primary/90 text-primary-foreground"><FilePlus className="mr-2 h-4 w-4" />Log Medical Record</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </CardHeader>
        <CardContent>{filteredMedicalTests.length === 0 ? <p className="text-muted-foreground text-center py-4">{medicalTestSearchTerm ? "No matching records found." : "No medical records logged."}</p> : (<ScrollArea className="max-h-[400px] pr-3"><div className="space-y-3">{filteredMedicalTests.map(test => { const { textClass, bgClass } = getCertStatusStyling(test.certificateStatus); return (<Card key={test.id} className={`p-3 shadow-sm ${test.certificateStatus === 'Expired' ? 'border-l-4 border-red-500' : test.certificateStatus === 'Expiring Soon' ? 'border-l-4 border-yellow-500' : '' }`}><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{test.employeeName} - {test.testType}{test.specificTestName ? ` (${test.specificTestName})` : ''}</h4><p className="text-xs text-muted-foreground">Date: {format(parseISO(test.testDate), "PPP")} | Fit: {test.isFitForWork === undefined ? 'N/A' : test.isFitForWork ? 'Yes' : 'No'}</p>{test.certificateExpiryDate && (<p className={`text-xs flex items-center gap-1 ${textClass}`}><ClockIcon className="h-3 w-3"/>Cert. Expiry: {format(parseISO(test.certificateExpiryDate), "PPP")} {test.certificateStatus && test.certificateStatus !== 'N/A' && <span className={`px-1.5 py-0.5 rounded-full text-xs ${bgClass}`}>{test.certificateStatus}</span>}</p>)}{test.followUpRequired && <p className="text-xs text-yellow-600 font-semibold flex items-center gap-1"><AlertTriangle className="h-3 w-3"/>Follow-up Required</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingMedicalTest(test)} aria-label="View medical test"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditMedicalTest(test)} disabled={!canManage} aria-label="Edit medical test"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deleteMedicalTestMutation.isPending && deleteMedicalTestMutation.variables === test.id)} aria-label="Delete medical test"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete Medical Test Record?</AlertDialogTitle></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteMedicalTest(test.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>)})}</div></ScrollArea>)}</CardContent>
      </Card>
      )}
      {viewingMedicalTest && <MedicalTestDetailsDialog record={viewingMedicalTest} segName={getSegName(viewingMedicalTest.segId)} onClose={() => setViewingMedicalTest(null)} />}
      {!recordView && <Separator/>}

      {recordView === "wellness-programs" && (
<Card id="wellness-programs">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><CardTitle className="flex items-center gap-2"><Users2Icon className="h-6 w-6 text-purple-500"/>Employee Wellness Programs</CardTitle><CardDescription>Manage and track wellness initiatives.</CardDescription></div>
            <div className="flex items-center gap-2">
                <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search wellness programs" type="search" className="pl-8 w-full sm:w-[200px]" value={wellnessProgramSearchTerm} onChange={(e) => setWellnessProgramSearchTerm(e.target.value)} /></div>
                <Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={handleOpenNewWellnessProgramForm} disabled={!canManage} className="bg-primary hover:bg-primary/90 text-primary-foreground"><Award className="mr-2 h-4 w-4" />Add Program</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
            </div>
        </CardHeader>
        <CardContent>{filteredWellnessPrograms.length === 0 ? <p className="text-muted-foreground text-center py-4">{wellnessProgramSearchTerm ? "No matching programs found." : "No wellness programs defined."}</p> : (<ScrollArea className="max-h-[300px] pr-3"><div className="space-y-3">{filteredWellnessPrograms.map(program => (<Card key={program.id} className="p-3 shadow-card"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{program.programName}</h4><p className="text-xs text-muted-foreground">Status: {program.status} | Start: {format(parseISO(program.startDate), "PPP")}</p></div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingWellnessProgram(program)} aria-label="View wellness program"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => handleEditWellnessProgram(program)} disabled={!canManage} aria-label="Edit wellness program"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deleteWellnessProgramMutation.isPending && deleteWellnessProgramMutation.variables === program.id)} aria-label="Delete wellness program"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete Wellness Program?</AlertDialogTitle><AlertDialogDescription>Delete "{program.programName}"?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteWellnessProgram(program.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>))}</div></ScrollArea>)}</CardContent>
      </Card>
      )}
      {viewingWellnessProgram && <WellnessProgramDetailsDialog program={viewingWellnessProgram} onClose={() => setViewingWellnessProgram(null)} />}
    </div>
    </TooltipProvider>
  );
}

