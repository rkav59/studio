"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { SearchField } from "@/components/ui/search-field";
import { StatusBadge } from "@/components/ui/status-badge";
import Link from "next/link";
import { RecordName } from "@/components/ui/record-name";
import { RecordAction } from "@/components/ui/record-action";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { toIso } from "@/lib/supabase/serialization";

import { useState, useEffect, useMemo } from 'react';
import Image from "next/image";
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlusCircle, CheckCheck, ClipboardList, Settings2, AlertTriangle, Activity, ClockIcon, AlertCircle, HardHat } from "lucide-react";
import type { PpeItem, PpeIssuanceRecord, PpeInspectionRecord, PpeItemStatus, PpeJobRoleMatrixEntry } from "@/lib/types";
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid, differenceInDays, isBefore } from 'date-fns';

import { AlertDialog, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { PpeItemDetailsDialog } from '@/components/ppe-management/ppe-item-details-dialog';
import { PpeIssuanceDetailsDialog } from '@/components/ppe-management/ppe-issuance-details-dialog';
import { PpeInspectionDetailsDialog } from '@/components/ppe-management/ppe-inspection-details-dialog'; 
import { PpeJobRoleMatrixDetailsDialog } from '@/components/ppe-management/ppe-job-role-matrix-details-dialog';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, addDoc, doc, updateDoc, deleteDoc, Timestamp } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from '@/lib/utils';

const PPE_ITEMS_COLLECTION = 'ppeItems';
const PPE_ISSUANCES_COLLECTION = 'ppeIssuances';
const PPE_INSPECTIONS_COLLECTION = 'ppeInspections';
const PPE_JOB_ROLE_MATRIX_COLLECTION = 'ppeJobRoleMatrix';
const REMINDER_LEAD_DAYS = 7; 

interface PpeItemWithInspectionInfo extends PpeItem {
  latestInspection?: PpeInspectionRecord;
  nextInspectionDate?: string;
  dueStatus?: 'Overdue' | 'Due Soon' | 'Scheduled' | 'OK';
}

export default function PpeManagementPage({ recordView }: { recordView?: "items" | "issuances" | "inspections" | "job-role-matrix" }) {
  const router = useRouter();
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();

  const [viewingPpeItem, setViewingPpeItem] = useState<PpeItem | null>(null);
  const [viewingPpeIssuance, setViewingPpeIssuance] = useState<PpeIssuanceRecord | null>(null);
  const [viewingPpeInspection, setViewingPpeInspection] = useState<PpeInspectionRecord | null>(null);
  const [viewingJobRoleEntry, setViewingJobRoleEntry] = useState<PpeJobRoleMatrixEntry | null>(null);
  const [inventorySearchTerm, setInventorySearchTerm] = useRegisterValue("ppe-management/page:inventorySearchTerm", "");
  const [issuanceSearchTerm, setIssuanceSearchTerm] = useRegisterValue("ppe-management/page:issuanceSearchTerm", "");
  const [inspectionSearchTerm, setInspectionSearchTerm] = useRegisterValue("ppe-management/page:inspectionSearchTerm", "");
  const [jobRoleSearchTerm, setJobRoleSearchTerm] = useRegisterValue("ppe-management/page:jobRoleSearchTerm", "");

  const canManage = useMemo(() => (userProfile && ['admin', 'she_officer', 'she_rep'].includes(userProfile.role)), [userProfile]);
  const disabledTooltipContent = "You do not have permission to perform this action.";

  // Fetch PPE Items
  const { data: ppeItems = [], isLoading: isLoadingPpeItems, error: ppeItemsError } = useQuery<PpeItem[]>({
    queryKey: [PPE_ITEMS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PPE_ITEMS_COLLECTION), where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), status: doc.data().status || 'Available' } as PpeItem));
    },
    enabled: !!user?.uid,
  });

  // Fetch PPE Issuances
  const { data: ppeIssuances = [], isLoading: isLoadingPpeIssuances, error: ppeIssuancesError } = useQuery<PpeIssuanceRecord[]>({
    queryKey: [PPE_ISSUANCES_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PPE_ISSUANCES_COLLECTION), where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            ...data,
            issuedDate: toIso(data.issuedDate),
          } as PpeIssuanceRecord;
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch PPE Inspections
  const { data: ppeInspections = [], isLoading: isLoadingPpeInspections, error: ppeInspectionsError } = useQuery<PpeInspectionRecord[]>({
    queryKey: [PPE_INSPECTIONS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PPE_INSPECTIONS_COLLECTION), where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          inspectionDate: toIso(data.inspectionDate),
          nextInspectionDate: data.nextInspectionDate ? toIso(data.nextInspectionDate) : undefined,
        } as PpeInspectionRecord
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch PPE Job Role Matrix
  const { data: ppeJobRoleMatrix = [], isLoading: isLoadingJobRoleMatrix, error: jobRoleMatrixError } = useQuery<PpeJobRoleMatrixEntry[]>({
    queryKey: [PPE_JOB_ROLE_MATRIX_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PPE_JOB_ROLE_MATRIX_COLLECTION), where("userId", "==", user.uid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PpeJobRoleMatrixEntry));
    },
    enabled: !!user?.uid,
  });

  const lowStockItems = useMemo(() => {
    return ppeItems.filter(item => item.currentStock < item.reorderLevel);
  }, [ppeItems]);

  // Mutations (example for PPE Item delete, others would follow similar pattern)
  const deletePpeItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      if (ppeIssuances.some(issuance => issuance.ppeItemId === itemId) || 
          ppeInspections.some(insp => insp.ppeItemId === itemId) ||
          ppeJobRoleMatrix.some(matrix => matrix.requiredPpeItemIds.includes(itemId)) ) {
        throw new Error("Cannot delete: This PPE item is linked to existing issuance, inspection, or job role matrix records.");
      }
      await deleteDoc(doc(db, PPE_ITEMS_COLLECTION, itemId));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PPE_ITEMS_COLLECTION, user?.uid] });
      toast({ title: "PPE Item Deleted" });
    },
    onError: (e: Error) => {
        const userFriendlyMessage = e.message.includes("linked to existing") 
            ? e.message
            : "An unexpected error occurred. Please try again.";
        toast({ title: "Error Deleting PPE Item", description: userFriendlyMessage, variant: "destructive" });
    },
  });

  const deletePpeIssuanceMutation = useMutation({
    mutationFn: (issuanceId: string) => deleteDoc(doc(db, PPE_ISSUANCES_COLLECTION, issuanceId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PPE_ISSUANCES_COLLECTION, user?.uid] });
      toast({ title: "PPE Issuance Record Deleted" });
    },
    onError: (e: Error) => toast({ title: "Error Deleting Issuance", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const deletePpeInspectionMutation = useMutation({
    mutationFn: (inspectionId: string) => deleteDoc(doc(db, PPE_INSPECTIONS_COLLECTION, inspectionId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PPE_INSPECTIONS_COLLECTION, user?.uid] });
      toast({ title: "PPE Inspection Record Deleted" });
    },
    onError: (e: Error) => toast({ title: "Error Deleting Inspection", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const deleteJobRoleEntryMutation = useMutation({
    mutationFn: (entryId: string) => deleteDoc(doc(db, PPE_JOB_ROLE_MATRIX_COLLECTION, entryId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PPE_JOB_ROLE_MATRIX_COLLECTION, user?.uid] });
      toast({ title: "Job Role Entry Deleted" });
    },
    onError: (e:Error) => toast({title: "Error Deleting Job Role Entry", description: "An unexpected error occurred. Please try again.", variant: "destructive"}),
  });


  const ppeItemsWithInspectionInfo = useMemo((): PpeItemWithInspectionInfo[] => {
    return ppeItems.map(item => {
      const itemInspections = ppeInspections
        .filter(insp => insp.ppeItemId === item.id && insp.nextInspectionDate && isValid(parseISO(insp.nextInspectionDate)))
        .sort((a, b) => parseISO(b.inspectionDate).getTime() - parseISO(a.inspectionDate).getTime()); 

      const latestRelevantInspection = itemInspections.find(insp => insp.nextInspectionDate);

      let dueStatus: PpeItemWithInspectionInfo['dueStatus'] = 'OK';
      let nextDueDate: string | undefined = undefined;

      if (latestRelevantInspection?.nextInspectionDate) {
        nextDueDate = latestRelevantInspection.nextInspectionDate;
        const dueDate = parseISO(nextDueDate);
        const today = new Date();
        today.setHours(0,0,0,0); 

        if (isBefore(dueDate, today)) {
          dueStatus = 'Overdue';
        } else if (differenceInDays(dueDate, today) <= REMINDER_LEAD_DAYS) {
          dueStatus = 'Due Soon';
        } else {
          dueStatus = 'Scheduled';
        }
      }
      return {
        ...item,
        latestInspection: latestRelevantInspection,
        nextInspectionDate: nextDueDate,
        dueStatus: (item.status && !['Available', 'Under Inspection'].includes(item.status || '')) ? undefined : dueStatus,
      };
    });
  }, [ppeItems, ppeInspections]);

  const allScheduledInspections = useMemo(() => {
    return ppeItemsWithInspectionInfo
      .filter(item => ['Overdue', 'Due Soon', 'Scheduled'].includes(item.dueStatus || ''))
      .sort((a, b) => {
        const dateA = a.nextInspectionDate ? parseISO(a.nextInspectionDate).getTime() : Infinity;
        const dateB = b.nextInspectionDate ? parseISO(b.nextInspectionDate).getTime() : Infinity;
        return dateA - dateB;
      });
  }, [ppeItemsWithInspectionInfo]);

  const upcomingOrOverdueInspections = useMemo(() => {
    return ppeItemsWithInspectionInfo.filter(item => item.dueStatus === 'Overdue' || item.dueStatus === 'Due Soon');
  }, [ppeItemsWithInspectionInfo]);

  useEffect(() => {
    if (upcomingOrOverdueInspections.length > 0) {
      const overdueCount = upcomingOrOverdueInspections.filter(item => item.dueStatus === 'Overdue').length;
      const dueSoonCount = upcomingOrOverdueInspections.filter(item => item.dueStatus === 'Due Soon').length;
      if (overdueCount > 0 || dueSoonCount > 0) {
        toast({
          title: "PPE Inspection Reminders",
          description: `${overdueCount} item(s) overdue, ${dueSoonCount} item(s) due soon. Check 'Inspection Schedule & Reminders'.`,
          variant: overdueCount > 0 ? "destructive" : "default", 
          duration: 10000,
        });
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingOrOverdueInspections]);


  const handleOpenNewPpeItemForm = () => router.push('/ppe-management/items/new');
  const handleEditPpeItem = (item: PpeItem) => router.push(`/ppe-management/items/edit/${item.id}`);
  const handleDeletePpeItem = (itemId: string) => deletePpeItemMutation.mutate(itemId);

  const handleOpenNewPpeIssuanceForm = () => {
    if (ppeItems.filter(item => (item.status || 'Available') === 'Available').length === 0) {
        toast({title: "No Available PPE Items", description: "Please add available PPE items to the inventory first.", variant: "destructive"});
        return;
    }
    router.push('/ppe-management/issuances/new');
  };
  const handleEditPpeIssuance = (issuance: PpeIssuanceRecord) => router.push(`/ppe-management/issuances/edit/${issuance.id}`);
  const handleDeletePpeIssuance = (issuanceId: string) => deletePpeIssuanceMutation.mutate(issuanceId);

  const handleOpenNewPpeInspectionForm = () => {
     if (ppeItems.length === 0) {
        toast({title: "No PPE Items", description: "Please add PPE items to inventory before logging inspections.", variant: "destructive"});
        return;
    }
    router.push('/ppe-management/inspections/new');
  }
  const handleEditPpeInspection = (inspection: PpeInspectionRecord) => router.push(`/ppe-management/inspections/edit/${inspection.id}`);
  const handleDeletePpeInspection = (inspectionId: string) => deletePpeInspectionMutation.mutate(inspectionId);

  const handleOpenNewJobRoleForm = () => {
    if (ppeItems.length === 0) {
        toast({title: "No PPE Items", description: "Please add PPE items to inventory first to define job role requirements.", variant: "destructive"});
        return;
    }
    router.push('/ppe-management/job-role-matrix/new');
  };
  const handleEditJobRoleEntry = (entry: PpeJobRoleMatrixEntry) => {
    router.push(`/ppe-management/job-role-matrix/edit/${entry.id}`);
  };
  const handleDeleteJobRoleEntry = (entryId: string) => deleteJobRoleEntryMutation.mutate(entryId);

  const getPpeItemName = (itemId: string) => ppeItems.find(item => item.id === itemId)?.name || "Unknown PPE";

  // Filtering Logic
  const filteredPpeItems = useMemo(() => ppeItemsWithInspectionInfo.filter(item => item.name.toLowerCase().includes(inventorySearchTerm.toLowerCase()) || item.type.toLowerCase().includes(inventorySearchTerm.toLowerCase()) || item.category.toLowerCase().includes(inventorySearchTerm.toLowerCase())), [ppeItemsWithInspectionInfo, inventorySearchTerm]);
  const filteredPpeIssuances = useMemo(() => ppeIssuances.filter(issuance => issuance.employeeName.toLowerCase().includes(issuanceSearchTerm.toLowerCase()) || getPpeItemName(issuance.ppeItemId).toLowerCase().includes(issuanceSearchTerm.toLowerCase())), [ppeIssuances, issuanceSearchTerm, ppeItems]);
  const filteredPpeInspections = useMemo(() => ppeInspections.filter(insp => getPpeItemName(insp.ppeItemId).toLowerCase().includes(inspectionSearchTerm.toLowerCase()) || (insp.uniquePpeIdentifier && insp.uniquePpeIdentifier.toLowerCase().includes(inspectionSearchTerm.toLowerCase())) || insp.inspectorName.toLowerCase().includes(inspectionSearchTerm.toLowerCase())), [ppeInspections, inspectionSearchTerm, ppeItems]);
  const filteredJobRoleMatrix = useMemo(() => ppeJobRoleMatrix.filter(entry => entry.jobRole.toLowerCase().includes(jobRoleSearchTerm.toLowerCase())), [ppeJobRoleMatrix, jobRoleSearchTerm]);


  

  

  const getDueDateStatusColor = (dueStatus?: PpeItemWithInspectionInfo['dueStatus']) => {
    if (!dueStatus) return 'text-muted-foreground';
    switch (dueStatus) {
      case 'Overdue': return 'text-[var(--status-critical-ink)] font-semibold';
      case 'Due Soon': return 'text-[var(--status-warning-ink)] font-semibold';
      case 'Scheduled': return 'text-[var(--status-info-ink)]';
      default: return 'text-muted-foreground';
    }
  };

  const isLoading = isLoadingPpeItems || (!recordView || recordView === "issuances") && isLoadingPpeIssuances
    || (!recordView || recordView === "inspections") && isLoadingPpeInspections
    || (!recordView || recordView === "job-role-matrix") && isLoadingJobRoleMatrix;
  const anyError = ppeItemsError || ((!recordView || recordView === "issuances") && ppeIssuancesError)
    || ((!recordView || recordView === "inspections") && ppeInspectionsError)
    || ((!recordView || recordView === "job-role-matrix") && jobRoleMatrixError);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <PageLoadingSkeleton />
        <p className="ml-3 text-lg text-muted-foreground">Loading PPE data...</p>
      </div>
    );
  }

  if (anyError) {
    return <div role="alert" className="py-6 text-destructive">PPE records could not be loaded. Refresh the page to try again.</div>;
  }

  return (
    <TooltipProvider>
    <div className="space-y-8">
      {recordView && <BackButton href="/ppe-management" label="Back to PPE Management" />}
      <div className="space-y-2">
        <PageHeading>
          {recordView ? ({"items": "PPE Inventory", "issuances": "PPE Issuance Log", "inspections": "PPE Inspection Log", "job-role-matrix": "PPE Job Role Matrix"} as const)[recordView] : "PPE Management"}
        </PageHeading>
      </div>

      {lowStockItems.length > 0 && (
        <Alert variant="destructive" className="shadow-card">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>PPE below reorder level</AlertTitle>
          <AlertDescription>
            The following PPE items are below their reorder level and require attention:
            <ul className="mt-2 list-inside list-disc text-sm tabular-nums">
              {lowStockItems.map(item => (
                <li key={item.id}>
                  <strong>{item.name}</strong> (Current Stock: {item.currentStock}, Reorder Level: {item.reorderLevel})
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

       {!recordView && (
        <ModuleSections
          inline
          title="PPE Management sections"
          groups={[
            { title: "Stock and issue", links: [
              { label: "PPE Inventory", href: "/ppe-management/items" },
              { label: "Issuance Log", href: "/ppe-management/issuances" },
              { label: "Job Role Matrix", href: "/ppe-management/job-role-matrix" },
            ] },
            { title: "Inspections", links: [
              { label: "Inspection Schedule", href: "#inspection-schedule" },
              { label: "Inspection Log", href: "/ppe-management/inspections" },
            ] },
          ]}
        />
      )}

      {!recordView && <section id="inspection-schedule" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header>
          <h2 className="type-title">Inspection Schedule &amp; Reminders</h2>

        </header>
        <div>
          {allScheduledInspections.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">No PPE items with scheduled inspections.</p>
          ) : (
            <ScrollArea className="max-h-[300px] pr-3">
              <ul className="divide-y divide-border border-y border-border">
                {allScheduledInspections.map(item => {
                  return (
                    <li key={`due-${item.id}`} className="min-w-0 space-y-2 py-3 [overflow-wrap:anywhere]"><div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          <h4 className="font-semibold text-md">{item.name} {item.latestInspection?.uniquePpeIdentifier ? `(ID: ${item.latestInspection.uniquePpeIdentifier})` : ''}</h4>
                          <p className={cn("text-sm tabular-nums", getDueDateStatusColor(item.dueStatus))}>
                            Status: {item.dueStatus}
                            {item.nextInspectionDate && ` (Due: ${format(parseISO(item.nextInspectionDate), "PPP")})`}
                          </p>
                          <p className="text-xs text-muted-foreground">Last Inspected: {item.latestInspection ? format(parseISO(item.latestInspection.inspectionDate), "PPP") : "N/A"}</p>
                        </div>
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button variant="outline" size="sm" onClick={() => canManage && router.push(`/ppe-management/inspections/new?ppeItemId=${item.id}`)} disabled={!canManage}>Inspect Now</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                      </div></li>
                  )
                })}
              </ul>
            </ScrollArea>
          )}
        </div>
      </section>}

      {recordView === "items" && (
<section id="ppe-inventory" className="space-y-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredPpeItems.length} {filteredPpeItems.length === 1 ? "item" : "items"}</p>

          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <SearchField containerClassName="relative flex-grow sm:flex-grow-0" placeholder="Search PPE inventory" aria-label="Search PPE inventory" className="w-full sm:w-[200px]" value={inventorySearchTerm} onChange={(e) => setInventorySearchTerm(e.target.value)} />
            <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={() => canManage && handleOpenNewPpeItemForm()} disabled={!canManage} className="bg-primary hover:bg-primary/90 text-primary-foreground"><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
          </div>
        </header>
        <div>
          {filteredPpeItems.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-4 text-center">{inventorySearchTerm ? <Button variant="outline" onClick={() => setInventorySearchTerm("")}>Clear search</Button> : (canManage ? <Button onClick={() => handleOpenNewPpeItemForm()}>Add PPE item</Button> : <Link className="ui-text-link" href="/settings#guide">Open guide</Link>)}</div>
          ) : (
            <Table stacked aria-label="PPE inventory" scrollLabel="PPE inventory table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Item</TableHead>
                      <TableHead scope="col">Stock</TableHead>
                      <TableHead scope="col">Status</TableHead>
                      <TableHead scope="col">Next inspection</TableHead>
                      <TableHead scope="col">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                {filteredPpeItems.map(item => (
                  <TableRow key={item.id}>
                              <th scope="row" role="rowheader" className="min-w-44 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingPpeItem(item)}>{item.name}</RecordName><span className="text-sm font-normal text-muted-foreground">{item.type} · {item.category}</span></th>
                              <TableCell mobileLabel="Stock" className="align-top"><p>{item.currentStock} on hand</p><p className="text-muted-foreground">Reorder at {item.reorderLevel}</p>{item.currentStock < item.reorderLevel && <p className="font-medium text-destructive">Low stock</p>}</TableCell>
                              <TableCell mobileLabel="Status" className="align-top"><StatusBadge>{item.status || 'Available'}</StatusBadge></TableCell>
                              <TableCell mobileLabel="Next inspection" className="align-top">{item.nextInspectionDate && ['Available', 'Under Inspection'].includes(item.status || '') ? <span className={cn("tabular-nums", getDueDateStatusColor(item.dueStatus))}>{format(parseISO(item.nextInspectionDate), "PPP")}{item.dueStatus && ` (${item.dueStatus})`}</span> : '—'}</TableCell>
                              <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + item.name} onClick={() => canManage && handleEditPpeItem(item)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                        <AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + item.name} disabled={!canManage || deletePpeItemMutation.isPending} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                          <DeleteConfirmation title="Delete PPE Item?" onConfirm={() => handleDeletePpeItem(item.id)}>Delete "{item.name}"? This action cannot be undone. Ensure it's not linked to active records.</DeleteConfirmation>
                        </AlertDialog>
                      </div></TableCell>
                            </TableRow>
                ))}
              </TableBody></Table>
          )}
        </div>
      </section>
      )}

      {viewingPpeItem && <PpeItemDetailsDialog item={viewingPpeItem} onClose={() => setViewingPpeItem(null)} />}

      {recordView === "issuances" && (
<section id="issuance-log" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredPpeIssuances.length} {filteredPpeIssuances.length === 1 ? "issuance" : "issuances"}</p>

          </div>
           <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <SearchField containerClassName="relative flex-grow sm:flex-grow-0" placeholder="Search PPE issuance records" aria-label="Search PPE issuance records" className="w-full sm:w-[200px]" value={issuanceSearchTerm} onChange={(e) => setIssuanceSearchTerm(e.target.value)} />
            <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={() => canManage && handleOpenNewPpeIssuanceForm()} disabled={!canManage || ppeItems.filter(i => (i.status || 'Available') === 'Available').length === 0}><PlusCircle className="mr-2 h-4 w-4" /> Log Issuance</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
          </div>
        </header>
        <div>
          {ppeItems.filter(i => (i.status || 'Available') === 'Available').length === 0 && ppeItems.length > 0 && <p className="text-center text-muted-foreground py-4">No PPE items currently marked 'Available' in inventory to log issuances.</p>}
          {filteredPpeIssuances.length === 0 && ppeItems.length > 0 && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">{issuanceSearchTerm ? <Button variant="outline" onClick={() => setIssuanceSearchTerm("")}>Clear search</Button> : (canManage ? <Button onClick={() => handleOpenNewPpeIssuanceForm()}>Log issuance</Button> : <Link className="ui-text-link" href="/settings#guide">Open guide</Link>)}</div>
          )}
          {filteredPpeIssuances.length > 0 && (
            <Table stacked aria-label="PPE issuance log" scrollLabel="PPE issuance log table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Employee</TableHead>
                  <TableHead scope="col">PPE and quantity</TableHead>
                  <TableHead scope="col">Issued</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPpeIssuances.map(issuance => (
                  <TableRow key={issuance.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingPpeIssuance(issuance)}>{issuance.employeeName}</RecordName></th>
                      <TableCell mobileLabel="PPE and quantity" className="min-w-28 align-top [overflow-wrap:anywhere]">{getPpeItemName(issuance.ppeItemId)} × {issuance.quantityIssued}</TableCell>
                      <TableCell mobileLabel="Issued" className="min-w-28 align-top [overflow-wrap:anywhere]">{format(parseISO(issuance.issuedDate), "PPP")}</TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + issuance.employeeName} onClick={() => canManage && handleEditPpeIssuance(issuance)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + issuance.employeeName} disabled={!canManage || deletePpeIssuanceMutation.isPending} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                          <DeleteConfirmation title="Delete Issuance Record?" onConfirm={() => handleDeletePpeIssuance(issuance.id)}>Delete this record? This cannot be undone.</DeleteConfirmation>
                        </AlertDialog>
                      </div></TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>
      )}

      {viewingPpeIssuance && <PpeIssuanceDetailsDialog issuance={viewingPpeIssuance} ppeItemName={getPpeItemName(viewingPpeIssuance.ppeItemId)} onClose={() => setViewingPpeIssuance(null)} />}

      {recordView === "inspections" && (
<section id="inspection-log" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredPpeInspections.length} {filteredPpeInspections.length === 1 ? "inspection" : "inspections"}</p>

          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <SearchField containerClassName="relative flex-grow sm:flex-grow-0" placeholder="Search PPE inspections" aria-label="Search PPE inspections" className="w-full sm:w-[200px]" value={inspectionSearchTerm} onChange={(e) => setInspectionSearchTerm(e.target.value)} />
            <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={() => canManage && handleOpenNewPpeInspectionForm()} disabled={!canManage || ppeItems.length === 0} className="bg-primary hover:bg-primary/90 text-primary-foreground"><PlusCircle className="mr-2 h-4 w-4" /> Log Inspection</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
          </div>
        </header>
        <div>
          {ppeItems.length === 0 && <div className="py-4 text-center"><Button onClick={() => handleOpenNewPpeItemForm()} disabled={!canManage}>Add PPE item first</Button></div>}
          {filteredPpeInspections.length === 0 && ppeItems.length > 0 && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">{inspectionSearchTerm ? <Button variant="outline" onClick={() => setInspectionSearchTerm("")}>Clear search</Button> : (canManage ? <Button onClick={() => handleOpenNewPpeInspectionForm()}>Log inspection</Button> : <Link className="ui-text-link" href="/settings#guide">Open guide</Link>)}</div>
          )}
          {filteredPpeInspections.length > 0 && (
            <Table stacked aria-label="PPE inspection log" scrollLabel="PPE inspection log table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">PPE item</TableHead>
                  <TableHead scope="col">Inspection details and status</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPpeInspections.map(inspection => (
                  <TableRow key={inspection.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingPpeInspection(inspection)}>{getPpeItemName(inspection.ppeItemId)} {inspection.uniquePpeIdentifier ? `(ID: ${inspection.uniquePpeIdentifier})`: ''}</RecordName></th>
                      <TableCell mobileLabel="Inspection details and status" className="min-w-28 align-top [overflow-wrap:anywhere]"><p className="text-xs text-muted-foreground">Inspector: {inspection.inspectorName} | Date: {format(parseISO(inspection.inspectionDate), "PPP")}</p><p>Status: <StatusBadge>{inspection.overallStatus}</StatusBadge></p>{inspection.nextInspectionDate && isValid(parseISO(inspection.nextInspectionDate)) && (
                             <p className="text-xs text-muted-foreground">Next Insp: {format(parseISO(inspection.nextInspectionDate), "PPP")}</p>
                        )}</TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + (getPpeItemName(inspection.ppeItemId))} onClick={() => canManage && handleEditPpeInspection(inspection)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + (getPpeItemName(inspection.ppeItemId))} disabled={!canManage || deletePpeInspectionMutation.isPending} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                          <DeleteConfirmation title="Delete Inspection Record?" onConfirm={() => handleDeletePpeInspection(inspection.id)}>Delete this inspection record? This cannot be undone.</DeleteConfirmation>
                        </AlertDialog>
                      </div></TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>
      )}

      {viewingPpeInspection && <PpeInspectionDetailsDialog inspection={viewingPpeInspection} ppeItemName={getPpeItemName(viewingPpeInspection.ppeItemId)} onClose={() => setViewingPpeInspection(null)} />}

      {/* PPE Job Role Matrix Section */}
      {recordView === "job-role-matrix" && (
<section id="job-role-matrix" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p role="status" className="text-sm text-muted-foreground tabular-nums">{filteredJobRoleMatrix.length} {filteredJobRoleMatrix.length === 1 ? "job role" : "job roles"}</p>

          </div>
           <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <SearchField containerClassName="relative flex-grow sm:flex-grow-0" placeholder="Search PPE job roles" aria-label="Search PPE job roles" className="w-full sm:w-[200px]" value={jobRoleSearchTerm} onChange={(e) => setJobRoleSearchTerm(e.target.value)} />
            <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><Button onClick={() => canManage && handleOpenNewJobRoleForm()} disabled={!canManage || ppeItems.length === 0} className="bg-primary hover:bg-primary/90 text-primary-foreground"><PlusCircle className="mr-2 h-4 w-4" /> Define Job Role</Button></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
          </div>
        </header>
        <div>
          {ppeItems.length === 0 && <div className="py-4 text-center"><Button onClick={() => handleOpenNewPpeItemForm()} disabled={!canManage}>Add PPE item first</Button></div>}
          {filteredJobRoleMatrix.length === 0 && ppeItems.length > 0 && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">{jobRoleSearchTerm ? <Button variant="outline" onClick={() => setJobRoleSearchTerm("")}>Clear search</Button> : (canManage ? <Button onClick={() => handleOpenNewJobRoleForm()}>Define job role</Button> : <Link className="ui-text-link" href="/settings#guide">Open guide</Link>)}</div>
          )}
          {filteredJobRoleMatrix.length > 0 && (
            <Table stacked aria-label="PPE job role matrix" scrollLabel="PPE job role matrix table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Job role</TableHead>
                  <TableHead scope="col">Requirements</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredJobRoleMatrix.map(entry => (
                  <TableRow key={entry.id}>
                      <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName onOpen={() => setViewingJobRoleEntry(entry)}>{entry.jobRole}</RecordName></th>
                      <TableCell mobileLabel="Requirements" className="min-w-28 align-top [overflow-wrap:anywhere]"><p className="text-xs text-muted-foreground">Requires: {entry.requiredPpeItemIds.length} PPE item(s)</p></TableCell>
                      <TableCell mobileLabel="Actions" className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><RecordAction action="edit" label={"Edit " + entry.jobRole} onClick={() => canManage && handleEditJobRoleEntry(entry)} disabled={!canManage} /></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip><AlertDialog><Tooltip><TooltipTrigger asChild><div tabIndex={canManage ? undefined : 0} className={cn(!canManage && "cursor-not-allowed")}><AlertDialogTrigger asChild><RecordAction action="delete" label={"Delete " + entry.jobRole} disabled={!canManage || deleteJobRoleEntryMutation.isPending} /></AlertDialogTrigger></div></TooltipTrigger>{!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                          <DeleteConfirmation title="Delete Job Role Entry?" onConfirm={() => handleDeleteJobRoleEntry(entry.id)}>Delete requirements for "{entry.jobRole}"? This cannot be undone.</DeleteConfirmation>
                        </AlertDialog>
                      </div></TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>
      )}

      {viewingJobRoleEntry && <PpeJobRoleMatrixDetailsDialog entry={viewingJobRoleEntry} ppeItems={ppeItems} onClose={() => setViewingJobRoleEntry(null)} />}


    </div>
    </TooltipProvider>
  );
}

