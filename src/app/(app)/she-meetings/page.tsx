"use client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";



import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { toIso } from "@/lib/supabase/serialization";
import { getSupabase } from "@/lib/supabase/client";

import { useState, useMemo } from 'react';
import Image from "next/image";
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlusCircle, Edit2, Trash2, Eye, CalendarRange, Users, ListChecks, Activity, ClockIcon, AlertTriangle, CheckCircle, Download, RefreshCw, Search, Mail } from "lucide-react"; // Added Search & Mail
import type { SheProgram, SheMeeting, MeetingActionItem, MeetingActionItemStatus } from "@/lib/types";
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid, isBefore, differenceInDays } from 'date-fns';

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { SheProgramDetailsDialog } from '@/components/she-meetings/she-program-details-dialog';
import { SheMeetingDetailsDialog } from '@/components/she-meetings/she-meeting-details-dialog';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, doc, deleteDoc, Timestamp, orderBy } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from '@/lib/utils';
import { sendActionItemReminders, type SendActionItemRemindersOutput } from '@/ai/flows/send-action-item-reminders-flow'; // Import new flow

const PROGRAMS_COLLECTION = 'shePrograms';
const MEETINGS_COLLECTION = 'sheMeetings';
const UPCOMING_MEETING_DAYS_THRESHOLD = 7;
const ACTION_ITEM_DUE_SOON_DAYS = 3;

export default function SheMeetingsPage({ recordView }: { recordView?: "programs" | "meetings" }) {
  const router = useRouter();
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();

  const [viewingProgram, setViewingProgram] = useState<SheProgram | null>(null);
  const [viewingMeeting, setViewingMeeting] = useState<SheMeeting | null>(null);
  const [isRefreshingUpcomingMeetings, setIsRefreshingUpcomingMeetings] = useState(false); // State for upcoming meetings refresh
  const [meetingSearchTerm, setMeetingSearchTerm] = useState("");

  const canCreate = useMemo(() => (userProfile && ['admin', 'she_officer', 'she_rep'].includes(userProfile.role)), [userProfile]);
  const canManage = useMemo(() => (userProfile && ['admin', 'she_officer'].includes(userProfile.role)), [userProfile]);
  const disabledTooltipContent = "You do not have permission to perform this action.";

    const sendRemindersMutation = useMutation({
    mutationFn: async () => {
      if (!user?.uid) throw new Error("User not authenticated.");
      const {data:{session}}=await getSupabase().auth.getSession();
      if(!session)throw new Error("Sign in to continue.");
      return sendActionItemReminders({ accessToken: session.access_token });
    },
    onSuccess: (data: SendActionItemRemindersOutput) => {
      toast({
        title: "Reminder Process Complete",
        description: data.message,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error Sending Reminders",
        description: error.message || "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Fetch SHE Programs
  const { data: programs = [], isLoading: isLoadingPrograms, error: programsError } = useQuery<SheProgram[]>({
    queryKey: [PROGRAMS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, PROGRAMS_COLLECTION), where("userId", "==", user.uid), orderBy("startDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id, ...data,
          startDate: toIso(data.startDate),
          endDate: data.endDate ? toIso(data.endDate) : undefined,
        } as SheProgram;
      });
    },
    enabled: !!user?.uid,
  });

  // Fetch SHE Meetings
  const { data: meetings = [], isLoading: isLoadingMeetings, error: meetingsError } = useQuery<SheMeeting[]>({
    queryKey: [MEETINGS_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, MEETINGS_COLLECTION), where("userId", "==", user.uid), orderBy("meetingDate", "desc"));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id, ...data,
          meetingDate: toIso(data.meetingDate),
          actionItems: (data.actionItems || []).map((ai: any) => ({
            ...ai,
            dueDate: ai.dueDate ? toIso(ai.dueDate) : undefined,
          })),
        } as SheMeeting;
      });
    },
    enabled: !!user?.uid,
  });

  const filteredMeetings = useMemo(() => {
    if (!meetingSearchTerm) {
      return meetings;
    }
    const lowercasedTerm = meetingSearchTerm.toLowerCase();
    return meetings.filter(meeting =>
      meeting.title.toLowerCase().includes(lowercasedTerm) ||
      meeting.meetingType.toLowerCase().includes(lowercasedTerm) ||
      meeting.locationOrPlatform.toLowerCase().includes(lowercasedTerm) ||
      (meeting.linkedProgramName && meeting.linkedProgramName.toLowerCase().includes(lowercasedTerm))
    );
  }, [meetings, meetingSearchTerm]);


  const deleteProgramMutation = useMutation({
    mutationFn: async (programId: string) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      if (meetings.some(meeting => meeting.linkedProgramId === programId)) {
        throw new Error("Cannot delete: This program is linked to existing meetings.");
      }
      await deleteDoc(doc(db, PROGRAMS_COLLECTION, programId));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PROGRAMS_COLLECTION, user?.uid] });
      toast({ title: "Program Deleted" });
    },
    onError: (e: Error) => {
        const userFriendlyMessage = "An unexpected error occurred while deleting the program. Please try again.";
        toast({ title: "Error Deleting Program", description: userFriendlyMessage, variant: "destructive" });
    },
  });

  const deleteMeetingMutation = useMutation({
    mutationFn: (meetingId: string) => deleteDoc(doc(db, MEETINGS_COLLECTION, meetingId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [MEETINGS_COLLECTION, user?.uid] });
      toast({ title: "Meeting Deleted" });
    },
    onError: (e: Error) => toast({ title: "Error Deleting Meeting", description: "An unexpected error occurred. Please try again.", variant: "destructive" }),
  });

  const handleOpenNewProgramForm = () => router.push('/she-meetings/programs/new');
  const handleEditProgram = (program: SheProgram) => router.push(`/she-meetings/programs/edit/${program.id}`);
  const handleDeleteProgram = (programId: string) => deleteProgramMutation.mutate(programId);

  const handleOpenNewMeetingForm = () => router.push('/she-meetings/meetings/new');
  const handleEditMeeting = (meeting: SheMeeting) => router.push(`/she-meetings/meetings/edit/${meeting.id}`);
  const handleDeleteMeeting = (meetingId: string) => deleteMeetingMutation.mutate(meetingId);

  const getProgramStatusColor = (status: SheProgram['status']) => ({
    'Planned': 'text-blue-500', 'Ongoing': 'text-green-600', 'Completed': 'text-gray-500', 'On Hold': 'text-yellow-500', 'Cancelled': 'text-red-500'
  }[status] || 'text-muted-foreground');

  const getMeetingTypeColor = (type: SheMeeting['meetingType']) => ({
    'Safety Committee': 'text-orange-500', 'Management Review': 'text-purple-500', 'Toolbox Talk': 'text-blue-500', 'Program Kick-off': 'text-blue-500', 'Program Review': 'text-indigo-500', 'Other': 'text-gray-500'
  }[type] || 'text-muted-foreground');

  const upcomingMeetings = useMemo(() => {
    const today = new Date(); today.setHours(0,0,0,0);
    const cutOffDate = new Date(today);
    cutOffDate.setDate(today.getDate() + UPCOMING_MEETING_DAYS_THRESHOLD);

    return meetings
      .filter(meeting => {
        if (!meeting.meetingDate || !isValid(parseISO(meeting.meetingDate))) return false;
        const meetingDateObj = parseISO(meeting.meetingDate);
        return meetingDateObj >= today && meetingDateObj <= cutOffDate;
      })
      .sort((a, b) => parseISO(a.meetingDate).getTime() - parseISO(b.meetingDate).getTime());
  }, [meetings]);

  const pendingActionItems = useMemo(() => {
    const items: Array<MeetingActionItem & { meetingTitle: string; meetingId: string; isOverdue: boolean; isDueSoon: boolean }> = [];
    const today = new Date(); today.setHours(0,0,0,0);

    meetings.forEach(meeting => {
      (meeting.actionItems || []).forEach(item => {
        if (item.status === 'Open' || item.status === 'In Progress') {
          let isOverdue = false;
          let isDueSoon = false;
          if (item.dueDate && isValid(parseISO(item.dueDate))) {
            const dueDateObj = parseISO(item.dueDate);
            isOverdue = isBefore(dueDateObj, today);
            if (!isOverdue) {
                isDueSoon = differenceInDays(dueDateObj, today) <= ACTION_ITEM_DUE_SOON_DAYS;
            }
          }
          items.push({ ...item, meetingTitle: meeting.title, meetingId: meeting.id, isOverdue, isDueSoon });
        }
      });
    });
    return items.sort((a,b) => {
        if (a.isOverdue && !b.isOverdue) return -1;
        if (!a.isOverdue && b.isOverdue) return 1;
        if (a.dueDate && b.dueDate) return parseISO(a.dueDate).getTime() - parseISO(b.dueDate).getTime();
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return a.description.localeCompare(b.description);
    });
  }, [meetings]);

  const getActionItemDateColor = (item: { isOverdue: boolean; isDueSoon: boolean; dueDate?: string; status: MeetingActionItemStatus }) => {
    if (item.status === 'Completed' || item.status === 'Deferred') return 'text-gray-500';
    if (item.isOverdue) return 'text-red-500 font-semibold';
    if (item.isDueSoon) return 'text-yellow-600 font-semibold';
    return 'text-muted-foreground';
  };

  const getActionItemStatusIcon = (status: MeetingActionItemStatus) => {
    switch (status) {
      case 'Open': return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case 'In Progress': return <ClockIcon className="h-4 w-4 text-blue-500" />;
      case 'Completed': return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'Deferred': return <ListChecks className="h-4 w-4 text-gray-500" />;
      default: return null;
    }
  };

  const handleDownloadMinutesTemplate = () => {
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>SHE Meeting Minutes and Action Items</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; line-height: 1.4; color: #333; }
        h1, h2, h3 { color: #2c3e50; } /* Darker blue for headings */
        h1 { font-size: 24px; border-bottom: 2px solid #3498DB; padding-bottom: 5px; }
        h2 { font-size: 20px; margin-top: 30px; color: #3498DB; } /* Primary blue for H2 */
        h3 { font-size: 16px; margin-top: 20px; color: #E67E22; } /* Accent orange for H3 */
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10pt; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }
        th { background-color: #f0f0f0; font-weight: bold; }
        .section { margin-bottom: 25px; }
        .placeholder { color: #888; font-style: italic; }
        ul { margin-top: 5px; padding-left: 20px; }
        li { margin-bottom: 5px; }
    </style>
</head>
<body>
    <PageHeading>SHE Meeting Minutes and Action Items</PageHeading>

    <div class="section">
        <h2>Meeting Details</h2>
        <p><strong>Meeting Title:</strong> <span class="placeholder">[Enter Meeting Title]</span></p>
        <p><strong>Date:</strong> <span class="placeholder">[Enter Date, e.g., YYYY-MM-DD]</span></p>
        <p><strong>Time:</strong> <span class="placeholder">[Enter Time, e.g., HH:MM AM/PM]</span></p>
        <p><strong>Type:</strong> <span class="placeholder">[Safety Committee / Management Review / Toolbox Talk / Other]</span></p>
        <p><strong>Location/Platform:</strong> <span class="placeholder">[Enter Location or Platform, e.g., Conference Room A, MS Teams]</span></p>
    </div>

    <div class="section">
        <h2>Attendees</h2>
        <p class="placeholder">[List attendees here. Consider using a table for larger meetings with columns like Name, Department, Signature (if physical).]</p>
        <pre class="placeholder" style="white-space: pre-wrap; background-color: #f9f9f9; border: 1px dashed #ccc; padding: 10px;">[Attendee 1 - Department A]\n[Attendee 2 - Department B]\n[Guest 1 - External]</pre>
    </div>

    <div class="section">
        <h2>Agenda / Topics Discussed</h2>
        <p class="placeholder">[List agenda items or topics discussed. Use bullet points or a numbered list for clarity.]</p>
        <ul>
            <li><span class="placeholder">[Agenda Item 1: Detailed description or question]</span></li>
            <li><span class="placeholder">[Agenda Item 2: Detailed description or question]</span></li>
            <li><span class="placeholder">[Add more agenda items as needed...]</span></li>
        </ul>
    </div>

    <div class="section">
        <h2>Minutes / Key Discussion Points</h2>
        <p class="placeholder">[For each agenda item, record the main discussion points, decisions made, and key outcomes. Be specific and clear.]</p>
        <h3>Topic 1: <span class="placeholder">[Agenda Item 1 Title]</span></h3>
        <pre class="placeholder" style="white-space: pre-wrap; background-color: #f9f9f9; border: 1px dashed #ccc; padding: 10px;">[Detailed minutes for Topic 1...]</pre>
        <h3>Topic 2: <span class="placeholder">[Agenda Item 2 Title]</span></h3>
        <pre class="placeholder" style="white-space: pre-wrap; background-color: #f9f9f9; border: 1px dashed #ccc; padding: 10px;">[Detailed minutes for Topic 2...]</pre>
    </div>

    <div class="section">
        <h2>Action Items</h2>
        <table>
            <thead>
                <tr>
                    <th style="width:5%;">#</th>
                    <th style="width:40%;">Action Item Description</th>
                    <th style="width:20%;">Assigned To</th>
                    <th style="width:15%;">Due Date</th>
                    <th style="width:20%;">Status</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>1</td>
                    <td><span class="placeholder">[Describe Action Item 1 clearly and concisely]</span></td>
                    <td><span class="placeholder">[Name/Team]</span></td>
                    <td><span class="placeholder">[YYYY-MM-DD]</span></td>
                    <td><span class="placeholder">[Open/In Progress/Completed/Deferred]</span></td>
                </tr>
                <tr>
                    <td>2</td>
                    <td><span class="placeholder">[Describe Action Item 2 clearly and concisely]</span></td>
                    <td><span class="placeholder">[Name/Team]</span></td>
                    <td><span class="placeholder">[YYYY-MM-DD]</span></td>
                    <td><span class="placeholder">[Open/In Progress/Completed/Deferred]</span></td>
                </tr>
                <!-- Add more rows by copying the tr block -->
                <tr>
                    <td><span class="placeholder">...</span></td>
                    <td><span class="placeholder">[Add more action items as needed]</span></td>
                    <td></td>
                    <td></td>
                    <td></td>
                </tr>
            </tbody>
        </table>
    </div>

    <div class="section">
        <h3>Next Meeting (if applicable)</h3>
        <p><strong>Date:</strong> <span class="placeholder">[Enter Date, e.g., YYYY-MM-DD]</span></p>
        <p><strong>Time:</strong> <span class="placeholder">[Enter Time, e.g., HH:MM AM/PM]</span></p>
        <p><strong>Location/Platform:</strong> <span class="placeholder">[Enter Location or Platform]</span></p>
        <p><strong>Tentative Agenda Items for Next Meeting:</strong></p>
        <p class="placeholder">[List any items to be carried over or new items for the next meeting.]</p>
    </div>

    <div class="section" style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #ccc;">
        <p><strong>Minutes recorded by:</strong> <span class="placeholder">[Your Name/Role]</span></p>
        <p><strong>Date minutes prepared:</strong> <span class="placeholder">[YYYY-MM-DD]</span></p>
        <p style="margin-top: 20px;"><strong>Approved by (if applicable):</strong> <span class="placeholder">[Name/Role of Approver]</span></p>
        <p><strong>Date approved:</strong> <span class="placeholder">[YYYY-MM-DD]</span></p>
    </div>
</body>
</html>`;
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "SHE_Meeting_Minutes_Template.html";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    toast({ title: "Template Downloaded", description: "SHE_Meeting_Minutes_Template.html has been downloaded. You can open it with Microsoft Word." });
  };

  const handleRefreshUpcomingMeetings = async () => {
    setIsRefreshingUpcomingMeetings(true);
    try {
      await queryClient.invalidateQueries({ queryKey: [MEETINGS_COLLECTION, user?.uid] });
      toast({ title: "Upcoming Meetings Refreshed", description: "The list of upcoming meetings has been updated." });
    } catch (e) {
      toast({ title: "Error Refreshing Meetings", description: "An unexpected error occurred. Please try again.", variant: "destructive" });
    } finally {
      setIsRefreshingUpcomingMeetings(false);
    }
  };

  const timelineEvents = useMemo(() => {
    const events: Array<{ type: 'Program' | 'Meeting'; date: string; title: string; status?: SheProgram['status']; data: SheProgram | SheMeeting }> = [];

    programs.forEach(p => {
        if (p.startDate && isValid(parseISO(p.startDate))) {
            events.push({ type: 'Program', date: p.startDate, title: p.programName, status: p.status, data: p });
        }
    });
    meetings.forEach(m => {
        if (m.meetingDate && isValid(parseISO(m.meetingDate))) {
            events.push({ type: 'Meeting', date: m.meetingDate, title: m.title, data: m });
        }
    });

    return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [programs, meetings]);

  const isLoading = (!recordView || recordView === "programs") && isLoadingPrograms
    || (!recordView || recordView === "meetings") && isLoadingMeetings;
  const anyError = ((!recordView || recordView === "programs") && programsError)
    || ((!recordView || recordView === "meetings") && meetingsError);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <PageLoadingSkeleton />
        <p className="ml-3 text-lg text-muted-foreground">Loading SHE Meetings & Programs data...</p>
      </div>
    );
  }
  if (anyError) {
    return <div className="text-red-500 text-center py-10">An unexpected error occurred. Please try again later.</div>;
  }

  return (
    <TooltipProvider>
    <div className="space-y-8">
      {recordView && <BackButton href="/she-meetings" label="Back to SHE Meetings & Programs" />}
      <div className="space-y-2">
        <PageHeading className="font-headline flex items-center gap-2">
          {recordView ? ({"programs": "SHE Programs", "meetings": "SHE Meetings"} as const)[recordView] : "SHE Meetings & Programs"}
        </PageHeading>
      </div>

       {!recordView && (
<Card>
        <CardHeader>
          <CardTitle>SHE Meetings & Programs sections</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link href="#reminders-section">Reminders</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href="#timeline-section">Timeline</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href="/she-meetings/programs">SHE Programs</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href="/she-meetings/meetings">SHE Meetings</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href="/she-meetings/online">Online meetings</Link></Button>
        </CardContent>
      </Card>
      )}

      {/* Reminders Section */}
      {!recordView && <div id="reminders-section" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2">Upcoming Meetings (Next {UPCOMING_MEETING_DAYS_THRESHOLD} Days)</CardTitle>
            <Button variant="ghost" size="icon" onClick={handleRefreshUpcomingMeetings} disabled={isRefreshingUpcomingMeetings} loading={isRefreshingUpcomingMeetings} aria-label="Refresh upcoming meetings" title="Refresh upcoming meetings">
                <RefreshCw className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {upcomingMeetings.length === 0 ? (
              <div className="py-4 text-center">{canCreate ? <Button onClick={handleOpenNewMeetingForm}>Schedule a meeting</Button> : <Button asChild variant="outline"><Link href="/settings#guide">Open guide</Link></Button>}</div>
            ) : (
              <ScrollArea className="max-h-[300px] pr-3">
                <ul className="space-y-3">
                  {upcomingMeetings.map(meeting => (
                    <li key={meeting.id} className="p-3 border rounded-md bg-blue-50 dark:bg-blue-900/20">
                      <h4 className="font-semibold">{meeting.title} <span className={`text-xs ${getMeetingTypeColor(meeting.meetingType)}`}>({meeting.meetingType})</span></h4>
                      <p className="text-sm text-muted-foreground">
                        Date: {format(parseISO(meeting.meetingDate), "PPP, p")}
                      </p>
                      <Button variant="outline" size="xs" className="mt-1 h-7 text-xs" onClick={() => setViewingMeeting(meeting)}>View Details</Button>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">Pending & Overdue Action Items</CardTitle>

            </div>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => sendRemindersMutation.mutate()}
                      disabled={!canManage || sendRemindersMutation.isPending || pendingActionItems.length === 0}
                      loading={sendRemindersMutation.isPending}
                      done={sendRemindersMutation.isSuccess}
                    >
                      <Mail className="mr-2 h-4 w-4" />
                      Email Reminders
                    </Button>
                  </div>
                </TooltipTrigger>
                {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                  {canManage && pendingActionItems.length === 0 && <TooltipContent><p>No pending items to send reminders for.</p></TooltipContent>}
              </Tooltip>
            </TooltipProvider>
          </CardHeader>
          <CardContent>
            {pendingActionItems.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">No open or in-progress action items.</p>
            ) : (
              <ScrollArea className="max-h-[300px] pr-3">
                <ul className="space-y-3">
                  {pendingActionItems.map(item => (
                    <li key={item.id} className={`p-3 border rounded-md ${item.isOverdue ? 'bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-700' : item.isDueSoon ? 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-300 dark:border-yellow-700' : 'bg-muted/30'}`}>
                      <p className="font-medium text-sm">{item.description}</p>
                      <p className="text-xs text-muted-foreground">Assigned to: {item.assignedTo}</p>
                      <p className={`text-xs ${getActionItemDateColor(item)}`}>
                        Due: {item.dueDate ? format(parseISO(item.dueDate), "PPP") : "Not Set"}
                        {item.isOverdue && " (Overdue!)"}
                        {item.isDueSoon && !item.isOverdue && " (Due Soon)"}
                      </p>
                      <div className="flex items-center gap-1 text-xs">
                        {getActionItemStatusIcon(item.status)} Status: {item.status}
                      </div>
                      <Button variant="link" size="xs" className="p-0 h-auto text-xs text-blue-600 hover:underline" onClick={() => { const m = meetings.find(meet => meet.id === item.meetingId); if (m) setViewingMeeting(m); }}>
                        From: {item.meetingTitle}
                      </Button>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>}

      {/* Timeline Section */}
      {!recordView && <section id="timeline-section" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header>
            <h2 className="text-lg font-semibold">Program & Meeting Timeline</h2>

        </header>
        <div>
            {timelineEvents.length === 0 ? (
                <p className="text-center py-4 text-muted-foreground">No programs or meetings with valid dates to display on the timeline.</p>
            ) : (
                <ScrollArea className="max-h-[500px] pr-3">
                    <div className="relative pl-6">
                        <div className="absolute left-0 top-0 h-full w-0.5 bg-border -translate-x-1/2 ml-3"></div>
                        <ul className="space-y-8">
                            {timelineEvents.map((event) => (
                                <li key={`${event.type}-${event.data.id}`} className="relative">
                                    <div className={`absolute -left-6 top-1 h-3 w-3 rounded-full border-2 border-background ${event.type === 'Program' ? 'bg-primary' : 'bg-accent'}`}></div>
                                    <div className="pl-4">
                                        <p className="text-xs text-muted-foreground">{format(parseISO(event.date), "PPP")}</p>
                                        <p className="font-semibold">
                                            {event.title} 
                                            <span className={`text-xs ml-2 font-normal ${event.type === 'Program' ? 'text-primary' : 'text-accent-foreground'}`}>({event.type})</span>
                                        </p>
                                        {event.type === 'Program' && (
                                            <p className={`text-xs font-medium ${getProgramStatusColor((event.data as SheProgram).status)}`}>Status: {(event.data as SheProgram).status}</p>
                                        )}
                                        <Button size="xs" variant="outline" className="mt-1 h-7 text-xs" onClick={() => event.type === 'Program' ? setViewingProgram(event.data as SheProgram) : setViewingMeeting(event.data as SheMeeting)}>
                                            View Details
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </ScrollArea>
            )}
        </div>
      </section>}

      {/* SHE Programs Section */}
      {recordView === "programs" && (
<section id="she-programs" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">SHE Programs</h2>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <div tabIndex={0} className={cn(!canCreate && "cursor-not-allowed")}>
                <Button onClick={() => canCreate && handleOpenNewProgramForm()} disabled={!canCreate} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                  <PlusCircle className="mr-2 h-4 w-4" /> Add New Program
                </Button>
              </div>
            </TooltipTrigger>
            {!canCreate && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
          </Tooltip>
        </header>
        <div>
          {programs.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">No SHE programs defined yet.</p>
          ) : (
            <Table aria-label="SHE programs" scrollLabel="SHE programs table scroll area" scrollClassName="max-h-[400px]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Program</TableHead>
                  <TableHead scope="col">Objective</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {programs.map(program => (
                  <TableRow key={program.id}>
                      <th scope="row" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]">{program.programName}<span className="block text-sm font-normal text-muted-foreground">{program.programType}</span></th>
                      <TableCell className="min-w-28 align-top [overflow-wrap:anywhere]">{program.objective.substring(0, 100)}{program.objective.length > 100 ? "…" : ""}</TableCell>
                      <TableCell className="min-w-28 align-top [overflow-wrap:anywhere]"><span className={getProgramStatusColor(program.status)}>{program.status}</span></TableCell>
                      <TableCell className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => setViewingProgram(program)}>View</Button><Tooltip>
                          <TooltipTrigger asChild>
                            <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                                <Button variant="secondary" size="sm" onClick={() => canManage && handleEditProgram(program)} disabled={!canManage}>Edit</Button>
                            </div>
                          </TooltipTrigger>
                          {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                        </Tooltip><AlertDialog>
                          <Tooltip>
                              <TooltipTrigger asChild>
                                <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                                  <AlertDialogTrigger asChild>
                                      <Button variant="destructive" size="sm" disabled={!canManage || deleteProgramMutation.isPending}><Trash2 className="mr-1 h-3 w-3" /> Delete</Button>
                                  </AlertDialogTrigger>
                                </div>
                              </TooltipTrigger>
                              {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                          </Tooltip>
                          <AlertDialogContent>
                            <AlertDialogHeader><AlertDialogTitle>Delete Program?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone. This will permanently delete the program "{program.programName}".</AlertDialogDescription></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteProgram(program.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                          </AlertDialogContent>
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
      {viewingProgram && <SheProgramDetailsDialog program={viewingProgram} onClose={() => setViewingProgram(null)} />}

      {/* SHE Meetings Section */}
      {recordView === "meetings" && (
<section id="she-meetings" className="min-w-0 space-y-4 border-t border-border pt-4">
        <header className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
                <Users className="h-6 w-6 text-accent-foreground"/>
                SHE Meetings
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Schedule upcoming meetings, including agenda and attendees. After meetings, update them to log minutes, track outcomes, and manage action items.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 w-full min-w-0">
             <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search SHE meetings" aria-label="Search SHE meetings"
                    type="search"

                    className="pl-8 w-full"
                    value={meetingSearchTerm}
                    onChange={(e) => setMeetingSearchTerm(e.target.value)}
                />
            </div>
            <div className="flex w-full max-w-full flex-wrap gap-2 sm:w-auto">
             <Button asChild variant="outline" className="flex-1 min-w-0 sm:flex-none"><Link href="/she-meetings/online">Online meetings</Link></Button>
             <Button onClick={handleDownloadMinutesTemplate} variant="outline" className="flex-1 min-w-0 whitespace-normal h-auto min-h-11">
                <Download className="mr-2 h-4 w-4" /> Download Minutes Template
             </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <div tabIndex={0} className={cn("flex-1 min-w-0", !canCreate && "cursor-not-allowed")}>
                    <Button onClick={() => canCreate && handleOpenNewMeetingForm()} disabled={!canCreate} className="bg-primary hover:bg-primary/90 text-primary-foreground w-full whitespace-normal h-auto min-h-11">
                        <PlusCircle className="mr-2 h-4 w-4" /> Schedule New Meeting
                    </Button>
                </div>
              </TooltipTrigger>
              {!canCreate && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
            </Tooltip>
          </div>
          </div>
        </header>
        <div>
          {filteredMeetings.length === 0 ? (
            <div className="py-4 text-center">{meetingSearchTerm ? <Button variant="outline" onClick={() => setMeetingSearchTerm("")}>Clear search</Button> : canCreate ? <Button onClick={handleOpenNewMeetingForm}>Schedule a meeting</Button> : <Button asChild variant="outline"><Link href="/settings#guide">Open guide</Link></Button>}</div>
          ) : (
            <Table aria-label="SHE meetings" scrollLabel="SHE meetings table scroll area" scrollClassName="max-h-[400px]" className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Meeting</TableHead>
                  <TableHead scope="col">Date and location</TableHead>
                  <TableHead scope="col">Follow-up</TableHead>
                  <TableHead scope="col">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMeetings.map(meeting => (
                  <TableRow key={meeting.id}>
                      <th scope="row" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]">{meeting.title}<span className={`block text-sm ${getMeetingTypeColor(meeting.meetingType)}`}>{meeting.meetingType}</span></th>
                      <TableCell className="min-w-28 align-top [overflow-wrap:anywhere]">{format(parseISO(meeting.meetingDate), "PPP")}<p>{meeting.locationOrPlatform}</p></TableCell>
                      <TableCell className="min-w-28 align-top [overflow-wrap:anywhere]"><p>{meeting.actionItems.filter(item => item.status === "Open" || item.status === "In Progress").length} open of {meeting.actionItems.length}</p>{meeting.linkedProgramName && <p className="text-muted-foreground">{meeting.linkedProgramName}</p>}</TableCell>
                      <TableCell className="align-top"><div className="flex min-w-36 flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => setViewingMeeting(meeting)}>View</Button><Tooltip>
                            <TooltipTrigger asChild>
                                <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                                    <Button variant="secondary" size="sm" onClick={() => canManage && handleEditMeeting(meeting)} disabled={!canManage}>Edit</Button>
                                </div>
                            </TooltipTrigger>
                            {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                        </Tooltip><AlertDialog>
                          <Tooltip>
                              <TooltipTrigger asChild>
                                <div tabIndex={0} className={cn(!canManage && "cursor-not-allowed")}>
                                  <AlertDialogTrigger asChild>
                                      <Button variant="destructive" size="sm" disabled={!canManage || deleteMeetingMutation.isPending}><Trash2 className="mr-1 h-3 w-3" /> Delete</Button>
                                  </AlertDialogTrigger>
                                </div>
                              </TooltipTrigger>
                              {!canManage && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}
                          </Tooltip>
                          <AlertDialogContent>
                            <AlertDialogHeader><AlertDialogTitle>Delete Meeting?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone. This will permanently delete the meeting "{meeting.title}".</AlertDialogDescription></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteMeeting(meeting.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                          </AlertDialogContent>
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
      {viewingMeeting && <SheMeetingDetailsDialog meeting={viewingMeeting} onClose={() => setViewingMeeting(null)} />}

    </div>
    </TooltipProvider>
  );
}

