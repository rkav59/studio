"use client";
import { PageHeading } from "@/components/ui/page-heading";


import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { useState, useEffect, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { PlusCircle, Edit2, Trash2, Eye, Siren, FileText, Box, ShieldAlert, Activity, Users, CalendarClock, ClockIcon, AlertTriangle, ListChecksIcon, Link as LinkIcon } from "lucide-react";
import { format, isValid, parseISO, differenceInDays, isBefore } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { EmergencyResourceDetailsDialog } from '@/components/emergency-preparedness/emergency-resource-details-dialog';
import { MockDrillDetailsDialog } from '@/components/emergency-preparedness/mock-drill-details-dialog';
import type { EmergencyPlan, EmergencyResource, MockDrill, DrillActionItem } from "@/lib/types";
import { Separator } from '@/components/ui/separator';
import { Alert, AlertTitle, AlertDescription as UiAlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, doc, updateDoc, deleteDoc, Timestamp, orderBy } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation'; // Added for navigation
import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from '@/lib/utils';

const PLANS_COLLECTION = 'emergencyPlans';
const RESOURCES_COLLECTION = 'emergencyResources';
const DRILLS_COLLECTION = 'mockDrills';
const REMINDER_LEAD_DAYS_EP = 14; 

interface DateStatusInfo {
  status: 'Overdue' | 'Upcoming' | 'OK';
  textClass: string;
  icon?: JSX.Element;
  displayText: string;
}

function getDateStatusInfo(dateInput?: string | Date, leadDays: number = REMINDER_LEAD_DAYS_EP): DateStatusInfo | null {
  if (!dateInput) return null;

  // This handles both string and Date objects gracefully
  const date = typeof dateInput === 'string' ? parseISO(dateInput) : dateInput;

  if (!isValid(date)) return null;

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const formattedDate = format(date, "PPP");
  if (isBefore(date, today)) return { status: 'Overdue', textClass: 'text-red-600 font-semibold', icon: <AlertTriangle className="h-3 w-3 mr-1" />, displayText: `${formattedDate} (Overdue)` };
  const daysDiff = differenceInDays(date, today);
  if (daysDiff <= leadDays) return { status: 'Upcoming', textClass: 'text-yellow-600 font-semibold', icon: <ClockIcon className="h-3 w-3 mr-1" />, displayText: `${formattedDate} (Upcoming)` };
  return { status: 'OK', textClass: 'text-muted-foreground', icon: <CalendarClock className="h-3 w-3 mr-1" />, displayText: formattedDate };
}

export default function EmergencyPreparednessPage({ recordView }: { recordView?: "plans" | "resources" | "drills" }) {
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter(); 

  const [viewingPlan, setViewingPlan] = useState<EmergencyPlan | null>(null);
  const [viewingResource, setViewingResource] = useState<EmergencyResource | null>(null);
  const [viewingDrill, setViewingDrill] = useState<MockDrill | null>(null);

  const canManage = useMemo(() => (userProfile && ['admin', 'she_officer'].includes(userProfile.role)), [userProfile]);
  const disabledTooltipContent = "You do not have permission to perform this action.";

  // Fetch Plans
  const { data: plans = [], isLoading: isLoadingPlans, error: plansError, refetch: reloadPlans } = useQuery<EmergencyPlan[]>({
    queryKey: [PLANS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PLANS_COLLECTION), where("userId", "==", user.uid), orderBy("planName"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, ...data, 
          lastReviewedDate: data.lastReviewedDate ? toIso(data.lastReviewedDate) : undefined,
          nextReviewDate: data.nextReviewDate ? toIso(data.nextReviewDate) : undefined,
        } as EmergencyPlan;
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch Resources
  const { data: resources = [], isLoading: isLoadingResources, error: resourcesError, refetch: reloadResources } = useQuery<EmergencyResource[]>({
    queryKey: [RESOURCES_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, RESOURCES_COLLECTION), where("userId", "==", user.uid), orderBy("name"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, ...data, 
          lastCheckedDate: data.lastCheckedDate ? toIso(data.lastCheckedDate) : undefined,
          nextCheckDate: data.nextCheckDate ? toIso(data.nextCheckDate) : undefined,
        } as EmergencyResource;
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch Drills
  const { data: drills = [], isLoading: isLoadingDrills, error: drillsError, refetch: reloadDrills } = useQuery<MockDrill[]>({
    queryKey: [DRILLS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, DRILLS_COLLECTION), where("userId", "==", user.uid), orderBy("scheduledDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, ...data, 
          scheduledDate: toIso(data.scheduledDate),
          actualDate: data.actualDate ? toIso(data.actualDate) : undefined,
          actionItems: (data.actionItems || []).map((ai: any) => ({
            ...ai,
            dueDate: ai.dueDate ? toIso(ai.dueDate) : undefined,
          })),
        } as MockDrill;
      });
    },
    enabled: !!user?.uid,
  });

  // Deletion Mutations remain on this page
  const deletePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      if (drills.some(drill => drill.linkedPlanId === planId)) {
        throw new Error("Cannot delete: This plan is linked to existing mock drills.");
      }
      await deleteDoc(doc(db, PLANS_COLLECTION, planId));
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: [PLANS_COLLECTION, user?.uid] }); toast({ title: "Plan Deleted" });},
    onError: (e: Error) => {
        const userFriendlyMessage = e.message.includes("linked to existing mock drills") 
            ? e.message
            : "An unexpected error occurred. Please try again.";
        toast({ title: "Error Deleting Plan", description: userFriendlyMessage, variant: "destructive", duration: 7000 });
    },
  });

  const deleteResourceMutation = useMutation({
    mutationFn: (resourceId: string) => deleteDoc(doc(db, RESOURCES_COLLECTION, resourceId)),
    onSuccess: () => { queryClient.invalidateQueries({queryKey: [RESOURCES_COLLECTION, user?.uid]}); toast({title: "Resource Deleted"});},
    onError: (e: Error) => toast({title: "Error Deleting Resource", description: "An unexpected error occurred. Please try again.", variant: "destructive"}),
  });

  const deleteDrillMutation = useMutation({
    mutationFn: (drillId: string) => deleteDoc(doc(db, DRILLS_COLLECTION, drillId)),
    onSuccess: () => { queryClient.invalidateQueries({queryKey: [DRILLS_COLLECTION, user?.uid]}); toast({title: "Drill Deleted"});},
    onError: (e: Error) => toast({title: "Error Deleting Drill", description: "An unexpected error occurred. Please try again.", variant: "destructive"}),
  });

  // Navigation handlers for Add/Edit
  const handleOpenNewPlanForm = () => router.push('/emergency-preparedness/plans/new');
  const handleEditPlan = (plan: EmergencyPlan) => router.push(`/emergency-preparedness/plans/edit/${plan.id}`);
  const handleDeletePlan = (planId: string) => deletePlanMutation.mutate(planId);

  const handleOpenNewResourceForm = () => router.push('/emergency-preparedness/resources/new');
  const handleEditResource = (resource: EmergencyResource) => router.push(`/emergency-preparedness/resources/edit/${resource.id}`);
  const handleDeleteResource = (resourceId: string) => deleteResourceMutation.mutate(resourceId);

  const handleOpenNewDrillForm = () => {
      if (plans.length === 0) {
        toast({title: "No Plans Available", description: "Please create an emergency plan before scheduling a drill.", variant: "destructive"});
        return;
    }
    router.push('/emergency-preparedness/drills/new');
  };
  const handleEditDrill = (drill: MockDrill) => router.push(`/emergency-preparedness/drills/edit/${drill.id}`);
  const handleDeleteDrill = (drillId: string) => deleteDrillMutation.mutate(drillId);


  const PlanDetailView = ({ plan }: { plan: EmergencyPlan }) => (
    <ScrollArea className="max-h-[70vh] pr-3 text-sm"><div className="space-y-3">
      <p><strong>Plan Type:</strong> {plan.planType}</p>
      <p><strong>Scope/Area:</strong> {plan.scope}</p>
      {plan.description && <p><strong>Description:</strong><br /><span className="whitespace-pre-wrap text-muted-foreground">{plan.description}</span></p>}
      {plan.lastReviewedDate && <p><strong>Last Reviewed:</strong> {format(parseISO(plan.lastReviewedDate), "PPP")}</p>}
      {plan.nextReviewDate && <p><strong>Next Review:</strong> {format(parseISO(plan.nextReviewDate), "PPP")}</p>}
    </div></ScrollArea>
  );

  const getDrillStatusColor = (status: MockDrill['status']) => ({Planned:'text-blue-500',Completed:'text-green-600',Cancelled:'text-red-500'}[status]||'text-muted-foreground');
  const getResourceStatusColor = (status: EmergencyResource['status']) => ({Operational:'text-green-600','Requires Maintenance':'text-yellow-600','Requires Refill':'text-yellow-600','Expired':'text-yellow-600','Out of Service':'text-red-600'}[status]||'text-muted-foreground');
  const pendingDrillActions = useMemo(() => drills.reduce((acc, drill) => acc + (drill.actionItems?.filter(item => item.status === 'Open' || item.status === 'In Progress').length || 0), 0), [drills]);

  const isLoading = (!recordView || recordView === "plans") && isLoadingPlans
    || (!recordView || recordView === "resources") && isLoadingResources
    || (!recordView || recordView === "drills") && isLoadingDrills;
  const anyError = ((!recordView || recordView === "plans") && plansError)
    || ((!recordView || recordView === "resources") && resourcesError)
    || ((!recordView || recordView === "drills") && drillsError);

  if (recordView && isLoading) {
    return (<div className="flex justify-center items-center h-screen"><PageLoadingSkeleton /></div>);
  }
  if (recordView && anyError) {
    return <div className="space-y-4"><PageHeading>Emergency Preparedness</PageHeading><p role="alert">Could not load this list.</p><Button variant="outline" onClick={() => void (recordView === "plans" ? reloadPlans() : recordView === "resources" ? reloadResources() : reloadDrills())}>Retry</Button><Button asChild variant="outline"><Link href="/emergency-preparedness">Back to Emergency Preparedness</Link></Button></div>;
  }

  return (
    <TooltipProvider>
    <div className="space-y-8">
      {recordView && <Button asChild variant="outline"><Link href="/emergency-preparedness">Back to Emergency Preparedness</Link></Button>}
      <div className="space-y-2">
        <PageHeading className="font-headline flex items-center gap-2">
          {recordView ? ({"plans": "Emergency Plans", "resources": "Resource Inventory", "drills": "Mock Drill Logbook"} as const)[recordView] : "Emergency Preparedness"}
        </PageHeading>
      </div>

      {!recordView && <div className="grid min-w-0 gap-6 md:grid-cols-3">
        {[
          { title: "Emergency Plans", description: "Response procedures and plan review dates.", href: "/emergency-preparedness/plans", count: plans.length, loading: isLoadingPlans, error: plansError, retry: reloadPlans, action: "Open plans" },
          { title: "Resource Inventory", description: "Emergency equipment, stock and inspection dates.", href: "/emergency-preparedness/resources", count: resources.length, loading: isLoadingResources, error: resourcesError, retry: reloadResources, action: "Open resources" },
          { title: "Mock Drill Logbook", description: "Scheduled drills, completed exercises and follow-up actions.", href: "/emergency-preparedness/drills", count: drills.length, loading: isLoadingDrills, error: drillsError, retry: reloadDrills, action: "Open drills" },
        ].map(section => <Card key={section.href} className="flex flex-col">
          <CardHeader><CardTitle>{section.title}</CardTitle><CardDescription>{section.description}</CardDescription></CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            {section.loading ? <p role="status" className="text-muted-foreground">Loading summary.</p> : section.error ? <div className="space-y-2"><p role="alert">Summary unavailable.</p><Button variant="outline" onClick={() => void section.retry()}>Retry summary</Button></div> : <p className="text-muted-foreground"><strong className="text-2xl font-semibold text-foreground">{section.count}</strong> {section.count === 1 ? "record" : "records"}</p>}
            <Button asChild variant="outline" className="mt-auto w-full"><Link href={section.href}>{section.action}</Link></Button>
          </CardContent>
        </Card>)}
      </div>}

      {!recordView && pendingDrillActions > 0 && (<Alert variant="info" className="shadow-card"><ListChecksIcon className="h-4 w-4" /><AlertTitle>Pending Drill Actions</AlertTitle><UiAlertDescription>There are <strong className="text-accent">{pendingDrillActions}</strong> pending action items from mock drills.</UiAlertDescription></Alert>)}

      {recordView === "plans" && (
<Card id="emergency-plans">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Emergency Plans</CardTitle>
          <Tooltip>
            <TooltipTrigger asChild>
                <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                    <Button onClick={() => canManage && handleOpenNewPlanForm()} disabled={!canManage} className="bg-primary hover:bg-primary/90"><PlusCircle className="mr-2 h-4 w-4" /> Create Plan</Button>
                </div>
            </TooltipTrigger>
            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
          </Tooltip>
        </CardHeader>
        <CardContent>{plans.length === 0 ? <p className="text-muted-foreground text-center py-4">No plans created.</p> : (
          <ScrollArea className="max-h-[400px] pr-3"><div className="space-y-3">{plans.map(plan => { const reviewDateStatus = getDateStatusInfo(plan.nextReviewDate); return (
            <Card key={plan.id} className="p-3 shadow-card"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{plan.planName}</h4><p className="text-xs text-muted-foreground">{plan.planType} - {plan.scope}</p>{reviewDateStatus && <p className={`text-xs flex items-center ${reviewDateStatus.textClass}`}>{reviewDateStatus.icon} Next Review: {reviewDateStatus.displayText}</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingPlan(plan)} aria-label="View emergency plan"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => canManage && handleEditPlan(plan)} disabled={!canManage} aria-label="Edit emergency plan"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deletePlanMutation.isPending && deletePlanMutation.variables === plan.id)} aria-label="Delete emergency plan"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete Plan?</AlertDialogTitle><AlertDialogDescription>Delete "{plan.planName}"?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeletePlan(plan.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>
          );})}</div></ScrollArea>
        )}</CardContent>
      </Card>
      )}
      {viewingPlan && <Dialog open={!!viewingPlan} onOpenChange={() => setViewingPlan(null)}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle className="flex items-center gap-2 text-primary"><FileText className="h-6 w-6"/>{viewingPlan.planName}</DialogTitle><DialogDescription>Details of the plan.</DialogDescription></DialogHeader><PlanDetailView plan={viewingPlan} /><DialogFooter className="pt-4 border-t"><DialogClose asChild><Button variant="outline">Close</Button></DialogClose><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={() => { if(canManage) {handleEditPlan(viewingPlan); setViewingPlan(null);} }} disabled={!canManage} className="bg-primary hover:bg-primary/90"><Edit2 className="mr-2 h-4 w-4"/>Edit</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip></DialogFooter></DialogContent></Dialog>}

      {recordView === "resources" && (
<Card id="resource-inventory">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Resource Inventory</CardTitle>
          <Tooltip>
            <TooltipTrigger asChild>
                <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                    <Button onClick={() => canManage && handleOpenNewResourceForm()} disabled={!canManage} className="bg-primary hover:bg-primary/90"><PlusCircle className="mr-2 h-4 w-4" /> Add Resource</Button>
                </div>
            </TooltipTrigger>
            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
          </Tooltip>
        </CardHeader>
        <CardContent>{resources.length === 0 ? <p className="text-muted-foreground text-center py-4">No resources logged.</p> : (
          <ScrollArea className="max-h-[400px] pr-3"><div className="space-y-3">{resources.map(resource => { const checkDateStatus = getDateStatusInfo(resource.nextCheckDate); return(
            <Card key={resource.id} className="p-3 shadow-card"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{resource.name} <span className="text-xs text-muted-foreground">({resource.type})</span></h4><p className="text-xs text-muted-foreground">Location: {resource.location} | Qty: {resource.quantity}</p><p className={`text-xs font-semibold ${getResourceStatusColor(resource.status)}`}>Status: {resource.status}</p>{checkDateStatus && <p className={`text-xs flex items-center ${checkDateStatus.textClass}`}>{checkDateStatus.icon} Next Check: {checkDateStatus.displayText}</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingResource(resource)} aria-label="View emergency resource"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => canManage && handleEditResource(resource)} disabled={!canManage} aria-label="Edit emergency resource"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deleteResourceMutation.isPending && deleteResourceMutation.variables === resource.id)} aria-label="Delete emergency resource"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete Resource?</AlertDialogTitle><AlertDialogDescription>Delete "{resource.name}"?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteResource(resource.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>
          );})}</div></ScrollArea>
        )}</CardContent>
      </Card>
      )}
      {viewingResource && <EmergencyResourceDetailsDialog resource={viewingResource} onClose={() => setViewingResource(null)} />}

      {recordView === "drills" && (
<Card id="drill-logbook">
        <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <CardTitle>Mock Drill Logbook</CardTitle>

            </div>
            <Tooltip>
                <TooltipTrigger asChild>
                    <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                         <Button onClick={() => canManage && handleOpenNewDrillForm()} disabled={!canManage || plans.length === 0} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                            <PlusCircle className="mr-2 h-4 w-4" /> Log/Schedule Drill
                        </Button>
                    </div>
                </TooltipTrigger>
                {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
            </Tooltip>
        </CardHeader>
        <CardContent>{drills.length === 0 ? <p className="text-muted-foreground text-center py-4">No mock drills recorded.</p> : (
          <ScrollArea className="max-h-[400px] pr-3"><div className="space-y-3">{drills.map(drill => { const scheduledDateStatus = drill.status === 'Planned' ? getDateStatusInfo(drill.scheduledDate, 0) : null; return (
            <Card key={drill.id} className="p-3 shadow-card"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><h4 className="font-semibold">{drill.drillName} <span className="text-xs text-muted-foreground">({drill.drillType})</span></h4><p className={`text-xs font-semibold ${getDrillStatusColor(drill.status)}`}>Status: {drill.status}</p>{scheduledDateStatus?.status === 'Overdue' ? <p className={`text-xs flex items-center ${scheduledDateStatus.textClass}`}>{scheduledDateStatus.icon} Scheduled: {scheduledDateStatus.displayText}</p> : <p className="text-xs text-muted-foreground">Scheduled: {format(parseISO(drill.scheduledDate), "PPP")}</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0 sm:justify-end"><Button variant="outline" size="sm" onClick={() => setViewingDrill(drill)} aria-label="View emergency drill"><Eye className="h-3 w-3"/></Button><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="secondary" size="sm" onClick={() => canManage && handleEditDrill(drill)} disabled={!canManage} aria-label="Edit emergency drill"><Edit2 className="h-3 w-3"/></Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={!canManage || (deleteDrillMutation.isPending && deleteDrillMutation.variables === drill.id)} aria-label="Delete emergency drill"><Trash2 className="h-3 w-3"/></Button></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete Drill?</AlertDialogTitle><AlertDialogDescription>Delete "{drill.drillName}"?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteDrill(drill.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div></Card>
          );})}</div></ScrollArea>
        )}</CardContent>
      </Card>
      )}
      {viewingDrill && <MockDrillDetailsDialog drill={viewingDrill} planName={viewingDrill.linkedPlanId ? plans.find(p=>p.id === viewingDrill.linkedPlanId)?.planName : undefined} onClose={() => setViewingDrill(null)} />}

    </div>
    </TooltipProvider>
  );
}

