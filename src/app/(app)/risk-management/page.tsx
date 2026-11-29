

"use client";
import { reviewIncidents } from "@/lib/incident-review";
import { classificationState, recordHref, incidentMatchesFilters } from "@/lib/audit-workflows";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { Suspense, useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertTriangle, ListChecks, Activity, PlusCircle, Eye, Edit2, Trash2, FileSignature, Target, ShieldQuestion, ShieldCheck, ClockIcon, UserCircleIcon, Link as LinkIcon, BookOpen, LayoutDashboard, Brain, Download, Landmark, Search, RefreshCw } from "lucide-react";
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, doc, deleteDoc, Timestamp, orderBy, updateDoc } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { ManualHazard, ManualRiskAssessment, RiskLevel, RiskAssessmentControl, RiskRegisterEntry, RiskRegisterStatus, SheqAudit, Incident } from "@/lib/types";
import { format, parseISO, isBefore, differenceInDays, isValid } from 'date-fns';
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
import { Separator } from "@/components/ui/separator";
import { riskMatrix, controlActionStatuses, riskAssessmentStatuses } from "@/lib/risk-assessment-config";
import { IncidentDetailsDialog } from "@/components/risk-management/incident-details-dialog";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Input } from '@/components/ui/input';
import { useBillingPlan } from "@/lib/billing/use-billing-plan";


const MANUAL_HAZARDS_COLLECTION = 'manualHazards';
const MANUAL_RISK_ASSESSMENTS_COLLECTION = 'manualRiskAssessments';
const RISK_REGISTER_ENTRIES_COLLECTION = 'riskRegisterEntries';
const INCIDENTS_COLLECTION = 'incidents';
const CONTROL_REMINDER_LEAD_DAYS = 7;
const RISK_REVIEW_REMINDER_LEAD_DAYS = 30;


interface ActiveControlAction extends RiskAssessmentControl {
  assessmentId: string;
  assessmentActivity: string;
  assessmentStatus: ManualRiskAssessment['status'];
}

export default function RiskManagementPage({ recordView }: { recordView?: "incidents" | "hazards" | "assessments" | "risk-register" | "controls" }) {
  return <Suspense fallback={<p role="status">Loading register.</p>}><RiskManagementContent recordView={recordView} /></Suspense>;
}
function RiskManagementContent({ recordView }: { recordView?: "incidents" | "hazards" | "assessments" | "risk-register" | "controls" }) {
  const router = useRouter();
  const { user, userProfile } = useAuth(); // Get userProfile from context
  const { blocksStarterBulkExport } = useBillingPlan();
  const { toast } = useToast(); 
  const queryClient = useQueryClient();
  const [viewingIncident, setViewingIncident] = useState<Incident | null>(null); 
  const [assessmentSearchTerm, setAssessmentSearchTerm] = useState(""); // State for search
  const [hazardSearchTerm, setHazardSearchTerm] = useState("");
  const [isRefreshingRegister, setIsRefreshingRegister] = useState(false); // New state for register refresh

  // --- Role-Based Access Control ---
  const canCreate = useMemo(() => (userProfile && ['admin', 'she_officer', 'she_rep'].includes(userProfile.role)), [userProfile]);
  const canManageRegister = useMemo(() => (userProfile && ['admin', 'she_officer'].includes(userProfile.role)), [userProfile]);
  const params = useSearchParams();
  const incidentFilter=params.get("status")??"", reviewFilter=params.get("review")??"";
  const recordableOnly=params.get("recordable")==="true";
  const period={from:Number(params.get("from")||0),to:Number(params.get("to")||Infinity)};
  const disabledTooltipContent = "You do not have permission to perform this action.";

  // Fetch Incidents
  const { data: incidents = [], isLoading: isLoadingIncidents, error: incidentsError } = useQuery<Incident[]>({
    queryKey: [INCIDENTS_COLLECTION, user?.uid, userProfile?.organizationId, userProfile?.role],
    queryFn: async () => {
      if (!user?.uid) return [];
      if (["admin","she_officer"].includes(userProfile?.role ?? "")) return reviewIncidents();
      const q = query(collection(db, INCIDENTS_COLLECTION), where("userId", "==", user.uid), orderBy("timestamp", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Incident));
    },
    enabled: !!user?.uid && recordView === "incidents",
  });

  // Incident Deletion Mutation
  const deleteIncidentMutation = useMutation({
    mutationFn: (incidentId: string) => deleteDoc(doc(db, INCIDENTS_COLLECTION, incidentId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [INCIDENTS_COLLECTION, user?.uid] });
      toast({ title: "Incident Deleted", description: "The incident record has been deleted." });
    },
    onError: (e:Error) => {
        const userFriendlyMessage = "An unexpected error occurred while deleting the incident. Please try again.";
        toast({title: "Error Deleting Incident", description: userFriendlyMessage, variant: "destructive"});
    },
  });


  // Fetch Manual Hazards
  const { data: manualHazards = [], isLoading: isLoadingHazards, error: hazardsError } = useQuery<ManualHazard[]>({
    queryKey: [MANUAL_HAZARDS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, MANUAL_HAZARDS_COLLECTION), where("userId", "==", user.uid), orderBy("dateIdentified", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), dateIdentified: toIso(doc.data().dateIdentified) } as ManualHazard));
    },
    enabled: !!user?.uid && recordView === "hazards",
  });

  // Fetch Manual Risk Assessments
  const { data: manualRiskAssessments = [], isLoading: isLoadingAssessments, error: assessmentsError } = useQuery<ManualRiskAssessment[]>({
    queryKey: [MANUAL_RISK_ASSESSMENTS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, MANUAL_RISK_ASSESSMENTS_COLLECTION), where("userId", "==", user.uid), orderBy("assessmentDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
            id: docSnap.id,
            ...data,
            assessmentDate: toIso(data.assessmentDate),
            reviewDate: data.reviewDate ? toIso(data.reviewDate) : undefined,
            additionalControls: (data.additionalControls || []).map((control: any) => ({
                ...control,
                dueDate: control.dueDate ? toIso(control.dueDate) : undefined,
            })),
        } as ManualRiskAssessment;
      });
    },
    enabled: !!user?.uid && !recordView,
  });

  // Fetch Risk Register Entries
  const { data: riskRegisterEntries = [], isLoading: isLoadingRiskRegister, error: riskRegisterError } = useQuery<RiskRegisterEntry[]>({
    queryKey: [RISK_REGISTER_ENTRIES_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, RISK_REGISTER_ENTRIES_COLLECTION), where("userId", "==", user.uid), orderBy("dateIdentified", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          dateIdentified: toIso(data.dateIdentified),
          treatmentDueDate: data.treatmentDueDate ? toIso(data.treatmentDueDate) : undefined,
          lastReviewedDate: data.lastReviewedDate ? toIso(data.lastReviewedDate) : undefined,
          nextReviewDate: data.nextReviewDate ? toIso(data.nextReviewDate) : undefined,
        } as RiskRegisterEntry;
      });
    },
    enabled: !!user?.uid && !recordView,
  });

  // Deletion Mutations
  const deleteHazardMutation = useMutation({
    mutationFn: (hazardId: string) => deleteDoc(doc(db, MANUAL_HAZARDS_COLLECTION, hazardId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [MANUAL_HAZARDS_COLLECTION, user?.uid] });
      toast({ title: "Hazard Deleted", description: "The hazard record has been deleted." });
    },
    onError: (e:Error) => {
        const userFriendlyMessage = "This hazard may be linked to a risk assessment. Please remove the link before deleting.";
        toast({title: "Error Deleting Hazard", description: userFriendlyMessage, variant: "destructive"});
    },
  });

  const deleteAssessmentMutation = useMutation({
    mutationFn: (assessmentId: string) => deleteDoc(doc(db, MANUAL_RISK_ASSESSMENTS_COLLECTION, assessmentId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [MANUAL_RISK_ASSESSMENTS_COLLECTION, user?.uid] });
      toast({ title: "Assessment Deleted", description: "The risk assessment has been deleted." });
    },
    onError: (e:Error) => {
        const userFriendlyMessage = "An unexpected error occurred while deleting the assessment. Please try again.";
        toast({title: "Error Deleting Assessment", description: userFriendlyMessage, variant: "destructive"});
    },
  });

  const deleteRiskRegisterEntryMutation = useMutation({
    mutationFn: (entryId: string) => deleteDoc(doc(db, RISK_REGISTER_ENTRIES_COLLECTION, entryId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [RISK_REGISTER_ENTRIES_COLLECTION, user?.uid] });
      toast({ title: "Risk Register Entry Deleted", description: "The entry has been removed from the risk register." });
    },
    onError: (e: Error) => {
        const userFriendlyMessage = "An unexpected error occurred while deleting the risk entry. Please try again.";
        toast({title: "Error Deleting Risk Entry", description: userFriendlyMessage, variant: "destructive"});
    },
  });

  // New mutation to update control status
  const updateControlStatusMutation = useMutation({
    mutationFn: async ({ assessmentId, controlId, newStatus }: { assessmentId: string, controlId: string, newStatus: Required<RiskAssessmentControl>['status'] }) => {
      if (!user?.uid) throw new Error("User not authenticated.");

      const assessmentToUpdate = manualRiskAssessments.find(a => a.id === assessmentId);
      if (!assessmentToUpdate) throw new Error("Parent assessment not found.");

      const updatedControls = assessmentToUpdate.additionalControls.map(control => {
        if (control.id === controlId) {
          return { ...control, status: newStatus };
        }
        return control;
      });

      const assessmentRef = doc(db, MANUAL_RISK_ASSESSMENTS_COLLECTION, assessmentId);
      await updateDoc(assessmentRef, { additionalControls: updatedControls });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [MANUAL_RISK_ASSESSMENTS_COLLECTION, user?.uid] });
      toast({
        title: "Control Status Updated",
        description: "The status of the control action has been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error Updating Status",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    },
  });

  const getRiskLevelColor = (level: RiskLevel | undefined) => level ? riskMatrix[level]?.color : 'bg-gray-200 text-gray-700';
  const getRiskRegisterStatusColor = (status: RiskRegisterStatus) => {
    switch (status) {
      case 'Open': return 'text-blue-600';
      case 'In Progress': return 'text-yellow-600';
      case 'Mitigated': return 'text-green-600';
      case 'Closed': return 'text-gray-500';
      case 'Accepted': return 'text-purple-600';
      default: return 'text-muted-foreground';
    }
  };
  const getIncidentStatusColor = (status?: Incident['status']) => {
    switch (status) {
      case 'Open': return 'text-blue-600 dark:text-blue-400';
      case 'Under Investigation': return 'text-yellow-600 dark:text-yellow-400';
      case 'Actions Pending': return 'text-orange-500 dark:text-orange-400';
      case 'Closed': return 'text-green-600 dark:text-green-400';
      default: return 'text-muted-foreground';
    }
  };

  const filteredAssessments = useMemo(() => {
    if (!assessmentSearchTerm) return manualRiskAssessments;
    const lowercasedTerm = assessmentSearchTerm.toLowerCase();
    return manualRiskAssessments.filter(a =>
        a.activityOrProcess.toLowerCase().includes(lowercasedTerm) ||
        a.scope.toLowerCase().includes(lowercasedTerm) ||
        a.assessedBy.toLowerCase().includes(lowercasedTerm)
    );
  }, [manualRiskAssessments, assessmentSearchTerm]);

  const filteredHazards = useMemo(() => {
    if (!hazardSearchTerm) return manualHazards;
    const lowercasedTerm = hazardSearchTerm.toLowerCase();
    return manualHazards.filter(h =>
        h.hazardDescription.toLowerCase().includes(lowercasedTerm) ||
        h.activityDescription.toLowerCase().includes(lowercasedTerm) ||
        h.identifiedBy.toLowerCase().includes(lowercasedTerm)
    );
  }, [manualHazards, hazardSearchTerm]);


  const activeControlActions = useMemo((): ActiveControlAction[] => {
    const controls: ActiveControlAction[] = [];
    manualRiskAssessments.forEach(assessment => {
      (assessment.additionalControls || []).forEach(control => {
        if (control.status && !['Completed', 'Cancelled'].includes(control.status)) {
          controls.push({
            ...control,
            assessmentId: assessment.id,
            assessmentActivity: assessment.activityOrProcess,
            assessmentStatus: assessment.status,
          });
        }
      });
    });
    return controls.sort((a, b) => {
        const aIsOverdue = a.dueDate && isBefore(parseISO(a.dueDate), new Date());
        const bIsOverdue = b.dueDate && isBefore(parseISO(b.dueDate), new Date());
        if (aIsOverdue && !bIsOverdue) return -1;
        if (!aIsOverdue && bIsOverdue) return 1;
        if (a.dueDate && b.dueDate) {
            const aDate = parseISO(a.dueDate); const bDate = parseISO(b.dueDate);
            if (aDate.getTime() !== bDate.getTime()) return aDate.getTime() - bDate.getTime();
        } else if (a.dueDate) return -1;
        else if (b.dueDate) return 1;
        return a.assessmentActivity.localeCompare(b.assessmentActivity);
    });
  }, [manualRiskAssessments]);

  const getControlDateStatusInfo = (dateString?: string): { textClass: string; icon?: JSX.Element; displayText: string; isOverdue: boolean } | null => {
    if (!dateString || !isValid(parseISO(dateString))) return null;
    const date = parseISO(dateString);
    const today = new Date(); today.setHours(0,0,0,0);
    const formattedDate = format(date, "PPP");
    let isOverdue = false;
    if (isBefore(date, today)) {
        isOverdue = true;
        return { textClass: 'text-red-600 font-semibold', icon: <AlertTriangle className="h-3 w-3 mr-1" />, displayText: `${formattedDate} (Overdue)`, isOverdue };
    }
    const daysDiff = differenceInDays(date, today);
    if (daysDiff <= CONTROL_REMINDER_LEAD_DAYS) {
        return { textClass: 'text-yellow-600 font-semibold', icon: <ClockIcon className="h-3 w-3 mr-1" />, displayText: `${formattedDate} (Upcoming)`, isOverdue };
    }
    return { textClass: 'text-muted-foreground', icon: <ClockIcon className="h-3 w-3 mr-1" />, displayText: formattedDate, isOverdue };
  };

  const getReviewDateStatusInfo = (dateString?: string): { textClass: string; icon?: JSX.Element; displayText: string; isOverdue: boolean } | null => {
    if (!dateString || !isValid(parseISO(dateString))) return null;
    const date = parseISO(dateString);
    const today = new Date(); today.setHours(0,0,0,0);
    const formattedDate = format(date, "PPP");
    let isOverdue = false;
    if (isBefore(date, today)) {
        isOverdue = true;
        return { textClass: 'text-red-600 font-semibold', icon: <AlertTriangle className="h-3 w-3 mr-1" />, displayText: `${formattedDate} (Overdue)`, isOverdue };
    }
    const daysDiff = differenceInDays(date, today);
    if (daysDiff <= RISK_REVIEW_REMINDER_LEAD_DAYS) {
        return { textClass: 'text-yellow-600 font-semibold', icon: <ClockIcon className="h-3 w-3 mr-1" />, displayText: `${formattedDate} (Upcoming)`, isOverdue };
    }
    return { textClass: 'text-muted-foreground', icon: <ClockIcon className="h-3 w-3 mr-1" />, displayText: formattedDate, isOverdue };
  };


  const getControlStatusColor = (status?: Required<RiskAssessmentControl>['status']) => {
    switch (status) {
        case 'Open': return 'text-blue-600';
        case 'In Progress': return 'text-yellow-600';
        case 'Completed': return 'text-green-600';
        case 'Overdue': return 'text-red-600 font-bold';
        case 'Cancelled': return 'text-gray-500 line-through';
        default: return 'text-muted-foreground';
    }
  };

  const escapeCsvCell = (cellData: any): string => {
    if (cellData === null || cellData === undefined) {
      return "";
    }
    const stringData = String(cellData);
    if (stringData.includes(',') || stringData.includes('\n') || stringData.includes('"')) {
      return `"${stringData.replace(/"/g, '""')}"`;
    }
    return stringData;
  };

  const handleDownloadRiskRegister = () => {
    if (riskRegisterEntries.length === 0) {
      toast({ title: "No Data", description: "There are no entries in the risk register to download.", variant: "default" });
      return;
    }

    const headers = [
      "ID", "Risk Title", "Description", "Date Identified", "Identified By", "Category", "Source",
      "Initial Likelihood", "Initial Severity", "Initial Risk Level",
      "Treatment Plan", "Risk Owner", "Treatment Due Date", "Status",
      "Residual Likelihood", "Residual Severity", "Residual Risk Level",
      "Last Reviewed Date", "Next Review Date", "Linked SHEQ Audit", "Notes"
    ];

    const rows = riskRegisterEntries.map(entry => [
      escapeCsvCell(entry.id),
      escapeCsvCell(entry.riskTitle),
      escapeCsvCell(entry.riskDescription),
      escapeCsvCell(entry.dateIdentified ? format(parseISO(entry.dateIdentified), "yyyy-MM-dd") : ""),
      escapeCsvCell(entry.identifiedBy),
      escapeCsvCell(entry.category),
      escapeCsvCell(entry.source),
      escapeCsvCell(entry.initialLikelihood),
      escapeCsvCell(entry.initialSeverity),
      escapeCsvCell(entry.initialRiskLevel),
      escapeCsvCell(entry.treatmentPlan),
      escapeCsvCell(entry.riskOwner),
      escapeCsvCell(entry.treatmentDueDate ? format(parseISO(entry.treatmentDueDate), "yyyy-MM-dd") : ""),
      escapeCsvCell(entry.status),
      escapeCsvCell(entry.residualLikelihood),
      escapeCsvCell(entry.residualSeverity),
      escapeCsvCell(entry.residualRiskLevel),
      escapeCsvCell(entry.lastReviewedDate ? format(parseISO(entry.lastReviewedDate), "yyyy-MM-dd") : ""),
      escapeCsvCell(entry.nextReviewDate ? format(parseISO(entry.nextReviewDate), "yyyy-MM-dd") : ""),
      escapeCsvCell(entry.linkedSheqAuditName || entry.linkedSheqAuditId),
      escapeCsvCell(entry.notes),
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", "risk_register.csv");
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast({ title: "Download Started", description: "Risk register CSV file is being downloaded." });
    } else {
        toast({ title: "Download Failed", description: "Your browser does not support direct downloads.", variant: "destructive" });
    }
  };

  const handleRefreshRiskRegister = async () => {
    setIsRefreshingRegister(true);
    try {
      await queryClient.invalidateQueries({ queryKey: [RISK_REGISTER_ENTRIES_COLLECTION, user?.uid] });
      toast({ title: "Risk Register Refreshed", description: "The risk register has been updated." });
    } catch (e) {
      toast({ title: "Error Refreshing", description: "Could not refresh the risk register.", variant: "destructive" });
    } finally {
      setIsRefreshingRegister(false);
    }
  };


  if ((!recordView && (isLoadingAssessments || isLoadingRiskRegister))
      || ((recordView === "assessments" || recordView === "controls") && isLoadingAssessments)
      || (recordView === "risk-register" && isLoadingRiskRegister)) {
    return (
        <div className="flex justify-center items-center h-screen">
            <PageLoadingSkeleton />
            <p className="ml-3 text-lg text-muted-foreground">Loading risk management data...</p>
        </div>
    );
  }

  const listError = ((recordView === "assessments" || recordView === "controls") && assessmentsError)
    || (recordView === "risk-register" && riskRegisterError);
  if (listError) {
    return <div role="alert" className="space-y-3 p-6"><p>This list could not be loaded.</p><Button onClick={() => void queryClient.refetchQueries({type: "active"})}>Retry</Button></div>;
  }



  return (
    <TooltipProvider>
    <div className="space-y-8">
      {!recordView && (assessmentsError || riskRegisterError) && <div role="alert"><p>Some sections could not be refreshed. Your logging actions remain available.</p><Button onClick={() => void queryClient.refetchQueries({type:"active"})}>Retry unavailable sections</Button></div>}
      {recordView === "incidents" && <p className="text-sm text-muted-foreground">{params.get("owner") === user?.uid || !canManageRegister ? "My records" : "Workspace incident review"}</p>}
      {recordView && <Button asChild variant="outline"><Link href="/risk-management">Back to risk management</Link></Button>}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight font-headline">
          {recordView === "incidents" ? "Logged incidents" : recordView === "hazards" ? "Logged hazards" : recordView === "assessments" ? "Risk Assessments" : recordView === "risk-register" ? "Risk Register" : recordView === "controls" ? "Control Monitoring" : "Risk Management"}
        </h1>
      </div>

      {!recordView && <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground"><Link className="underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-blue-700" href="/risk-management/assessments">Risk assessments</Link><Link className="underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-blue-700" href="/risk-management/risk-register">Risk register</Link><Link className="underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-blue-700" href="/risk-management/controls">Control monitoring</Link><Link className="underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-blue-700" href="#ai-tools">AI tools</Link></nav>}

    {(recordView === "incidents" || !recordView) && <>{/* Incident Log Section */}
    <Card id="incident-log" className="shadow-card">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle className="flex items-center gap-2">Incident Log</CardTitle>

            </div>
             <Tooltip>
              <TooltipTrigger asChild>
                <div tabIndex={0} className={cn(!canCreate && "cursor-not-allowed")}>
                  <Button onClick={() => canCreate && router.push('/risk-management/incidents/new')} disabled={!canCreate} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
                      <PlusCircle className="mr-2 h-4 w-4" /> Log New Incident/Event
                  </Button>
                </div>
              </TooltipTrigger>
              {!canCreate && (
                <TooltipContent>
                  <p>{disabledTooltipContent}</p>
                </TooltipContent>
              )}
            </Tooltip>
        </CardHeader>
        <CardContent>
            {recordView && isLoadingIncidents && <p role="status">Loading incidents.</p>}
            {incidentsError && <div role="alert"><p>Incident records could not be refreshed. Loaded rows remain below.</p><Button variant="outline" onClick={() => void queryClient.refetchQueries({ queryKey: [INCIDENTS_COLLECTION, user?.uid] })}>Retry incidents</Button></div>}
            {recordView && <div className="flex flex-wrap gap-2 mb-3"><Button asChild variant="outline"><Link href="/risk-management/incidents">All reports</Link></Button><Button asChild variant="outline"><Link href="/risk-management/incidents?status=open">Unresolved reports</Link></Button><Button asChild variant="outline"><Link href="/risk-management/incidents?review=pending">Awaiting review</Link></Button></div>}
            {!recordView ? <Button asChild variant="outline"><Link href="/risk-management/incidents">View logged incidents</Link></Button> : incidents.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No incidents, near misses, or hazards logged yet.</p>
            ) : (
                <ScrollArea className="h-[400px] pr-3">
                    <div className="space-y-3">
                        {incidents.filter(incident => incidentMatchesFilters(incident,{owner:params.get("owner")??undefined,from:period.from,to:period.to,unresolved:incidentFilter==="open",awaitingReview:reviewFilter==="pending",recordable:recordableOnly})).map(incident => (
                           <Card key={incident.id} className="p-3 shadow-card">
                                <div className="flex flex-col gap-2">
                                    <div>
                                        <h4 className="font-semibold">{incident.type}: {incident.description.substring(0, 70)}{incident.description.length > 70 ? '...' : ''}</h4>
                                        <p className="text-xs text-muted-foreground">
                                            Date: {format(parseISO(incident.timestamp), "PPPp")} | Location: {incident.location}
                                        </p>
                                        <p className="text-sm">{classificationState(incident)}</p><p className={`text-xs font-semibold ${getIncidentStatusColor(incident.status)}`}>Status: {incident.status || 'Open'}</p>
                                        {incident.spillResponse && <p className="text-xs font-semibold text-primary">Environmental spill response</p>}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                        <Button variant="outline" size="sm" onClick={() => router.push(recordHref("incidents", incident.id))}><Eye className="mr-1 h-3 w-3"/>View</Button>
                                        {canCreate && (
                                          <Button asChild variant="outline" className="min-h-11">
                                            <Link href={`/risk-management/investigations?incident=${encodeURIComponent(incident.id)}`}>{incident.spillResponse ? "Investigate spill" : "Investigate"}</Link>
                                          </Button>
                                        )}
                                        <Button disabled={incident.userId !== user?.uid} variant="secondary" size="sm" onClick={() => router.push(`/risk-management/incidents/edit/${incident.id}`)}><Edit2 className="mr-1 h-3 w-3"/>Edit</Button>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button aria-label={`Delete incident: ${incident.description}`} variant="destructive" size="sm" disabled={incident.userId !== user?.uid || (deleteIncidentMutation.isPending && deleteIncidentMutation.variables === incident.id)}>
                                                    {deleteIncidentMutation.isPending && deleteIncidentMutation.variables === incident.id ? <Skeleton className="h-3 w-3 rounded-sm" aria-hidden="true" /> : <Trash2 className="h-3 w-3"/>}
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader><AlertDialogTitle>Delete Incident?</AlertDialogTitle><AlertDialogDescription>Are you sure you want to delete this {incident.type.toLowerCase()} record?</AlertDialogDescription></AlertDialogHeader>
                                                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteIncidentMutation.mutate(incident.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                </ScrollArea>
            )}
        </CardContent>
    </Card>
    {viewingIncident && <IncidentDetailsDialog incident={viewingIncident} canInvestigate={!!canCreate} onClose={() => setViewingIncident(null)} />}
    </>}

    {(recordView === "hazards" || !recordView) && <>{/* Manual Hazard Log Section */}
    <Card id="manual-hazard-log" className="shadow-card">
      <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
              <CardTitle className="flex items-center gap-2">Hazard Log</CardTitle>
              <CardDescription>A register of manually identified hazards. These can be linked to risk assessments.</CardDescription>
          </div>
          <div className="flex w-full md:w-auto items-center gap-2">
              {recordView && <div className="relative flex-grow sm:flex-grow-0"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search hazards" type="search" className="pl-8 w-full sm:w-[200px]" value={hazardSearchTerm} onChange={(e) => setHazardSearchTerm(e.target.value)} /></div>}
              <Tooltip>
                  <TooltipTrigger asChild><div tabIndex={0} className={cn(!canCreate && "cursor-not-allowed")}><Button onClick={() => canCreate && router.push('/risk-management/hazards/new')} disabled={!canCreate} className=""><PlusCircle className="mr-2 h-4 w-4"/>Log New Hazard</Button></div></TooltipTrigger>
                  {!canCreate && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
              </Tooltip>
          </div>
      </CardHeader>
      <CardContent>
          {recordView && isLoadingHazards && <p role="status">Loading hazards.</p>}
          {hazardsError && <div role="alert"><p>Hazards could not be refreshed.</p><Button onClick={() => void queryClient.refetchQueries({queryKey:[MANUAL_HAZARDS_COLLECTION, user?.uid]})}>Retry hazards</Button></div>}
          {!recordView ? <Button asChild variant="outline"><Link href="/risk-management/hazards">View logged hazards</Link></Button> : filteredHazards.length === 0 ? (
              <div className="py-4 text-center">{hazardSearchTerm ? <Button variant="outline" onClick={() => setHazardSearchTerm("")}>Clear search</Button> : canCreate ? <Button onClick={() => router.push("/risk-management/hazards/new")}>Log a hazard</Button> : <Button variant="outline" onClick={() => router.push("/settings#guide")}>Open guide</Button>}</div>
          ) : (
              <ScrollArea className="max-h-[400px] pr-3">
                  <div className="space-y-3">
                      {filteredHazards.map(hazard => (
                          <Card key={hazard.id} className="p-3 shadow-card"><Button asChild variant="outline"><Link href={recordHref("manualHazards", hazard.id)}>View hazard</Link></Button>
                              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                      <h4 className="font-semibold">{hazard.hazardDescription}</h4>
                                      <p className="text-xs text-muted-foreground">Activity: {hazard.activityDescription}</p>
                                      <p className="text-xs text-muted-foreground">Identified by: {hazard.identifiedBy} on {format(parseISO(hazard.dateIdentified), "PPP")}</p>
                                  </div>
                                  <div className="flex w-full flex-wrap gap-2 sm:ml-2 sm:w-auto sm:shrink-0 sm:justify-end">
                                      <Button variant="secondary" size="sm" aria-label={`Edit hazard: ${hazard.hazardDescription}`} onClick={() => router.push(`/risk-management/hazards/edit/${hazard.id}`)}><Edit2 className="h-3 w-3" /></Button>
                                      <AlertDialog>
                                          <AlertDialogTrigger asChild><Button variant="destructive" size="sm" aria-label={`Delete hazard: ${hazard.hazardDescription}`} disabled={deleteHazardMutation.isPending && deleteHazardMutation.variables === hazard.id}><Trash2 className="h-3 w-3" /></Button></AlertDialogTrigger>
                                          <AlertDialogContent>
                                              <AlertDialogHeader><AlertDialogTitle>Delete Hazard?</AlertDialogTitle><AlertDialogDescription>This will not delete linked risk assessments, but the link will be broken. Are you sure you want to delete this hazard record?</AlertDialogDescription></AlertDialogHeader>
                                              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteHazardMutation.mutate(hazard.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                          </AlertDialogContent>
                                      </AlertDialog>
                                  </div>
                              </div>
                          </Card>
                      ))}
                  </div>
              </ScrollArea>
          )}
      </CardContent>
    </Card></>}

      {/* Manual Risk Assessments Section */}
       {recordView === "assessments" && (
<Card id="manual-risk-assessments" className="shadow-card">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle className="flex items-center gap-2">Risk Assessments</CardTitle>

            </div>
             <div className="flex w-full md:w-auto items-center gap-2">
                <div className="relative flex-grow sm:flex-grow-0">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input aria-label="Search risk assessments"
                        type="search"

                        className="pl-8 w-full sm:w-[250px]"
                        value={assessmentSearchTerm}
                        onChange={(e) => setAssessmentSearchTerm(e.target.value)}
                    />
                </div>
                <Tooltip>
                    <TooltipTrigger asChild>
                      <div tabIndex={0} className={cn(!canCreate && "cursor-not-allowed")}>
                        <Button onClick={() => canCreate && router.push('/risk-management/assessments/new')} disabled={!canCreate} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                            <PlusCircle className="mr-2 h-4 w-4" /> Conduct New Assessment
                        </Button>
                      </div>
                    </TooltipTrigger>
                    {!canCreate && ( <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent> )}
                  </Tooltip>
            </div>
        </CardHeader>
        <CardContent>
            {filteredAssessments.length === 0 ? (
                <div className="py-4 text-center">{assessmentSearchTerm ? <Button variant="outline" onClick={() => setAssessmentSearchTerm("")}>Clear search</Button> : canCreate ? <Button onClick={() => router.push("/risk-management/assessments/new")}>Create assessment</Button> : <Button variant="outline" onClick={() => router.push("/settings#guide")}>Open guide</Button>}</div>
            ) : (
                <ScrollArea className="max-h-[400px] pr-3">
                    <div className="space-y-3">
                        {filteredAssessments.map(assessment => {
                            const displayRiskLevel = assessment.residualRiskLevel || assessment.initialRiskLevel;
                            return (
                                <Card key={assessment.id} className="p-3 shadow-card">
                                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                            <h4 className="font-semibold">{assessment.activityOrProcess}</h4>
                                            <p className="text-xs text-muted-foreground">Assessed by: {assessment.assessedBy} on {format(parseISO(assessment.assessmentDate), "PPP")}</p>
                                            <p className="text-xs">Risk Level: <span className={`px-1.5 py-0.5 rounded-full text-xs ${getRiskLevelColor(displayRiskLevel)}`}>{displayRiskLevel}</span></p>
                                            <p className="text-xs">Status: {assessment.status}</p>
                                        </div>
                                        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
                                            <Button variant="outline" size="sm" onClick={() => router.push(`/risk-management/assessments/edit/${assessment.id}`)}>
                                                <Edit2 className="mr-1 h-3 w-3" />Edit
                                            </Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button variant="destructive" size="sm" disabled={deleteAssessmentMutation.isPending && deleteAssessmentMutation.variables === assessment.id}>
                                                        <Trash2 className="mr-1 h-3 w-3" />Delete
                                                    </Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Delete Risk Assessment?</AlertDialogTitle>
                                                        <AlertDialogDescription>Are you sure you want to delete the assessment for "{assessment.activityOrProcess}"?</AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteAssessmentMutation.mutate(assessment.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </div>
                                    </div>
                                </Card>
                            )
                        })}
                    </div>
                </ScrollArea>
            )}
        </CardContent>
    </Card>
      )}

      {/* Risk Register Section */}
      {recordView === "risk-register" && (
<Card id="risk-register" className="shadow-card">
        <CardHeader className="flex flex-col gap-4">
            <div>
                <CardTitle className="flex items-center gap-2">Risk Register (Centralized Risk Recording &amp; Reporting)</CardTitle>
                <CardDescription>A central log of significant risks, automatically populated from completed Risk Assessments. This provides a live overview of the risk landscape (ISO 31000: Recording &amp; Reporting).</CardDescription>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 self-end">
                <Button onClick={handleRefreshRiskRegister} variant="outline" disabled={isRefreshingRegister} loading={isRefreshingRegister}>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Refresh
                </Button>
                <Button onClick={handleDownloadRiskRegister} variant="outline" disabled={blocksStarterBulkExport} title={blocksStarterBulkExport ? "Bulk CSV export is available on Professional and Organization plans." : undefined}>
                    <Download className="mr-2 h-4 w-4" /> Download as CSV
                </Button>
            </div>
        </CardHeader>
        <CardContent>
            {riskRegisterEntries.length === 0 ? (
                <div className="py-4 text-center">{canCreate ? <Button onClick={() => router.push("/risk-management/assessments/new")}>Create a risk assessment</Button> : <Button variant="outline" onClick={() => router.push("/settings#guide")}>Open guide</Button>}</div>
            ) : (
                <ScrollArea className="max-h-[400px] pr-3">
                    <div className="space-y-3">
                        {riskRegisterEntries.map(entry => {
                            const displayRiskLevel = entry.residualRiskLevel || entry.initialRiskLevel;
                            const reviewDateStatus = getReviewDateStatusInfo(entry.nextReviewDate);
                            return (
                                <Card key={entry.id} className="p-3 shadow-card">
                                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                            <h4 className="font-semibold">{entry.riskTitle}</h4>
                                            <p className="text-xs text-muted-foreground">Category: {entry.category || "N/A"} | Owner: {entry.riskOwner || "N/A"}</p>
                                            <p className="text-xs">Risk Level: <span className={`px-1.5 py-0.5 rounded-full text-xs ${getRiskLevelColor(displayRiskLevel)}`}>{displayRiskLevel}</span></p>
                                            <p className={`text-xs font-semibold ${getRiskRegisterStatusColor(entry.status)}`}>Status: {entry.status}</p>
                                            {reviewDateStatus && <p className={`text-xs flex items-center ${reviewDateStatus.textClass}`}>{reviewDateStatus.icon}{reviewDateStatus.displayText}</p>}
                                            {entry.linkedSheqAuditName && <p className="text-xs text-muted-foreground flex items-center"><LinkIcon className="h-3 w-3 mr-1"/>Linked Audit: {entry.linkedSheqAuditName}</p>}
                                        </div>
                                        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
                                            <Button variant="outline" size="sm" onClick={() => router.push(`/risk-management/risk-register/edit/${entry.id}`)}><Edit2 className="mr-1 h-3 w-3"/>Edit</Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild><Button variant="destructive" size="sm"><Trash2 className="mr-1 h-3 w-3"/>Delete</Button></AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader><AlertDialogTitle>Delete Risk Entry?</AlertDialogTitle><AlertDialogDescription>Are you sure you want to delete "{entry.riskTitle}"?</AlertDialogDescription></AlertDialogHeader>
                                                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteRiskRegisterEntryMutation.mutate(entry.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </div>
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

      {/* Active Risk Control Actions Section */}
      {recordView === "controls" && (
<Card id="control-monitoring" className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Risk Treatment &amp; Control Monitoring
          </CardTitle>
          <CardDescription>
            Track the progress and effectiveness of control actions identified in risk assessments (ISO 31000: Risk Treatment, Monitoring &amp; Review). Ensure treatments are implemented and risks are managed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeControlActions.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">No pending control actions found from risk assessments.</p>
          ) : (
            <ScrollArea className="max-h-[400px] pr-3">
              <div className="space-y-3">
                {activeControlActions.map(control => {
                  const dateStatus = getControlDateStatusInfo(control.dueDate);
                  const statusColor = getControlStatusColor(control.status);
                  return (
                    <Card key={control.id} className={`p-3 shadow-sm border-l-4 ${dateStatus?.isOverdue && control.status !== 'Completed' ? 'border-red-500' : 'border-transparent'}`}>
                      <div className="flex flex-col sm:flex-row justify-between items-start">
                        <div className="mb-2 sm:mb-0 flex-grow">
                          <p className="font-semibold text-md leading-tight">{control.description}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            From Assessment:
                            <Button variant="link" size="sm" className="h-auto p-0 ml-1 text-xs text-blue-600 hover:underline" onClick={() => router.push(`/risk-management/assessments/edit/${control.assessmentId}`)}>
                                <LinkIcon className="h-3 w-3 mr-1"/>{control.assessmentActivity}
                            </Button>
                             (Status: {control.assessmentStatus})
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs mt-1">
                            {control.responsiblePerson && <p className="flex items-center gap-1"><UserCircleIcon className="h-3 w-3 text-muted-foreground"/>Resp: {control.responsiblePerson}</p>}
                            {dateStatus && <p className={`flex items-center gap-1 ${dateStatus.textClass}`}>{dateStatus.icon}Due: {dateStatus.displayText}</p>}
                            <p className={`flex items-center gap-1 font-semibold ${statusColor}`}>Status:</p>
                          </div>
                        </div>
                        <div className="flex w-full min-w-0 flex-wrap gap-2 self-start sm:w-auto sm:self-center sm:justify-end">
                          <Select
                            value={control.status}
                            onValueChange={(newStatus: Required<RiskAssessmentControl>['status']) => {
                              updateControlStatusMutation.mutate({
                                assessmentId: control.assessmentId,
                                controlId: control.id,
                                newStatus,
                              });
                            }}
                            disabled={updateControlStatusMutation.isPending && updateControlStatusMutation.variables?.controlId === control.id}
                          >
                            <SelectTrigger className="w-[150px] h-9 text-xs">
                              <SelectValue placeholder="Set status..." />
                            </SelectTrigger>
                            <SelectContent>
                              {controlActionStatuses.map(status => (
                                <SelectItem key={status} value={status} className="text-xs">
                                  {status}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9"
                                onClick={() => router.push(`/risk-management/assessments/edit/${control.assessmentId}`)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Edit full assessment</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
      )}

      {!recordView && <Separator />}

      {/* AI Assisted Tools & Legal Register */}
        {!recordView && (
<Card id="ai-tools" className="shadow-card">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">Intelligent Risk Tools</CardTitle>
                <CardDescription>Utilize AI for deeper insights and access relevant legal information (ISO 31000: Risk Analysis &amp; Evaluation Support, Establishing Context).</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Button onClick={() => router.push('/risk-management/ai-hazard-identification')} variant="outline" className="h-auto min-h-11 justify-start whitespace-normal py-3 text-left">
                    <AlertTriangle className="h-5 w-5 mr-3 text-orange-500"/>
                    <div>
                        <span className="font-semibold">AI Hazard Identification</span>
                        <p className="text-xs text-muted-foreground">Describe activity for hazard suggestions.</p>
                    </div>
                </Button>
                <Button onClick={() => router.push('/risk-management/ai-risk-assessment-suggestion')} variant="outline" className="h-auto min-h-11 justify-start whitespace-normal py-3 text-left">
                    <ShieldQuestion className="h-5 w-5 mr-3 text-blue-500"/>
                     <div>
                        <span className="font-semibold">AI Risk Assessment Assist</span>
                        <p className="text-xs text-muted-foreground">Get suggestions for controls &amp; methods.</p>
                    </div>
                </Button>
                 <Button onClick={() => router.push('/risk-management/ai-root-cause-suggestion')} variant="outline" className="h-auto min-h-11 justify-start whitespace-normal py-3 text-left">
                    <Brain className="h-5 w-5 mr-3 text-purple-500"/>
                     <div>
                        <span className="font-semibold">AI Root Cause Suggestions</span>
                        <p className="text-xs text-muted-foreground">Explore potential root causes.</p>
                    </div>
                </Button>
                 <Button onClick={() => router.push('/risk-management/legal-register')} variant="outline" className="h-auto min-h-11 justify-start whitespace-normal py-3 text-left">
                    <Landmark className="h-5 w-5 mr-3 text-green-600"/>
                     <div>
                        <span className="font-semibold">SHEQ Legal Register</span>
                        <p className="text-xs text-muted-foreground">View AI-generated legal items for your country.</p>
                    </div>
                </Button>
            </CardContent>
        </Card>
      )}


    </div>
    </TooltipProvider>
  );
}
