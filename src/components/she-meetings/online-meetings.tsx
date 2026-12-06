"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeading } from "@/components/ui/page-heading";
import { Textarea } from "@/components/ui/textarea";
import { teamsJoinUrl } from "@/lib/teams/meeting-url";
import { TeamsConnectionSettings, teamsRequest } from "@/components/settings/teams-connection-settings";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";

const route = "/she-meetings/online";
const columns = "id,host_id,title,agenda,starts_at,ends_at,cancelled_at,version,teams_join_url,teams_managed,teams_synced_version";
const pageSize = 20;
const validId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type Schedule = {
  id: string; host_id: string; title: string; agenda: string; starts_at: string;
  ends_at: string; cancelled_at: string | null; version: number;
  teams_join_url: string | null; teams_managed: boolean; teams_synced_version: number | null;
};
type Candidate = { id: string; name: string };
type MeetingValues = { title: string; agenda: string; start: string; end: string; invitees: string[]; teamsLink: string };
const scheduleRoles = ["admin", "she_officer", "she_rep"];

function stateOf(meeting: Schedule) {
  if (meeting.cancelled_at) return "Cancelled";
  if (Date.parse(meeting.ends_at) <= Date.now()) return "Ended";
  if (Date.parse(meeting.starts_at) <= Date.now()) return "In scheduled window";
  return "Scheduled";
}

function showTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}

function localInput(date: Date) {
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function errorText(error: unknown, fallback: string) {
  if (!error || typeof error !== "object" || !("code" in error)) return fallback;
  if (["42P01", "PGRST202", "PGRST205"].includes(String(error.code))) {
    return "Online meeting scheduling is not set up for this environment.";
  }
  if (["P0001", "42501"].includes(String(error.code)) && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

export function OnlineMeetingsList() {
  const { user, userProfile } = useAuth();
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["online-meetings", user?.uid, userProfile?.organizationId, "list", page],
    enabled: !!user?.uid && !!userProfile,
    queryFn: async () => {
      const { data, error } = await getSupabase().from("online_meeting_schedules").select(columns)
        .order("starts_at", { ascending: false }).order("id").range(page * pageSize, (page + 1) * pageSize);
      if (error) throw error;
      return data as Schedule[];
    },
  });

  return <section className="space-y-6">
    <BackButton href="/she-meetings" label="Back to SHE Meetings & Programs" />
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <PageHeading>Online meetings</PageHeading>
        <p className="text-muted-foreground">Schedule meetings for your workspace and join calls through Microsoft Teams.</p>
      </div>
      {scheduleRoles.includes(userProfile?.role ?? "") &&
        <Button asChild className="w-full sm:w-auto"><Link href={route + "/new"}>Schedule online meeting</Link></Button>}
    </div>
    <TeamsConnectionSettings />
    <Card>
      <CardHeader><CardTitle>Your online meetings</CardTitle><CardDescription>Times are shown in your device’s time zone.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {query.isPending && <p role="status">Loading online meetings…</p>}
        {query.isError && <>
          <p role="alert">{errorText(query.error, "Could not load online meetings.")}</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>Retry</Button>
        </>}
        {!query.isError && query.data && (query.data.length === 0 ? <p>No online meetings on this page.</p> :
          <ul className="divide-y">
            {query.data.slice(0, pageSize).map(meeting => <li key={meeting.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="font-medium">{meeting.title}</p>
                <p className="text-sm text-muted-foreground">{showTime(meeting.starts_at)} · {stateOf(meeting)} · {meeting.host_id === user?.uid ? "Host" : "Invited"}</p>
              </div>
              <Button variant="outline" asChild className="w-full sm:w-auto">
                <Link href={route + "/" + meeting.id} aria-label={"View meeting: " + meeting.title}>View meeting</Link>
              </Button>
            </li>)}
          </ul>)}
        {(page > 0 || (query.data?.length ?? 0) > pageSize) && <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={page === 0 || query.isFetching} onClick={() => setPage(p => p - 1)}>Previous page</Button>
          <span>Page {page + 1}</span>
          <Button type="button" variant="outline" disabled={(query.data?.length ?? 0) <= pageSize || query.isFetching} onClick={() => setPage(p => p + 1)}>Next page</Button>
        </div>}
      </CardContent>
    </Card>
  </section>;
}

export function OnlineMeetingDetail({ id }: { id: string }) {
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();
  const [editVersion, setEditVersion] = useState<number | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const key = ["online-meetings", user?.uid, userProfile?.organizationId, "detail", id];
  const query = useQuery({
    queryKey: key,
    enabled: !!user?.uid && !!userProfile && validId.test(id),
    queryFn: async () => {
      const { data, error } = await getSupabase().from("online_meeting_schedules").select(columns).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Schedule | null;
    },
  });
  const cancel = useMutation({
    mutationFn: async (version: number) => {
      const { error } = await getSupabase().rpc("cancel_online_meeting", { meeting_id: id, expected_version: version });
      if (error) throw error;
    },
    onSuccess: async () => {
      setConfirmCancel(false);
      await queryClient.invalidateQueries({ queryKey: ["online-meetings", user?.uid] });
    },
  });
  const meeting = query.isError ? null : query.data;
  const isEditable = meeting && meeting.host_id === user?.uid &&
    scheduleRoles.includes(userProfile?.role ?? "") && !meeting.cancelled_at && Date.parse(meeting.ends_at) > Date.now();
  return <section className="space-y-6">
    <BackButton href={route} label="Back to online meetings" />
    {!validId.test(id) || query.isSuccess && !meeting ? (
      <><PageHeading>Meeting unavailable</PageHeading><p>Only the host and currently invited workspace members can open this meeting.</p></>
    ) : query.isError ? (
      <><PageHeading>Online meeting</PageHeading><p role="alert">{errorText(query.error, "Could not load this meeting.")}</p><Button type="button" variant="outline" onClick={() => void query.refetch()}>Retry</Button></>
    ) : !meeting ? <p role="status">Loading meeting…</p> : <>
      <PageHeading>{meeting.title}</PageHeading>
      <Card>
        <CardHeader><CardTitle>Meeting details</CardTitle><CardDescription>{stateOf(meeting)}</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="font-medium">Starts</dt><dd><time dateTime={meeting.starts_at}>{showTime(meeting.starts_at)}</time></dd></div>
            <div><dt className="font-medium">Ends</dt><dd><time dateTime={meeting.ends_at}>{showTime(meeting.ends_at)}</time></dd></div>
          </dl>
          <div><h2 className="font-medium">Agenda</h2><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{meeting.agenda || "No agenda added."}</p></div>
          <TeamsMeetingControls meeting={meeting} host={meeting.host_id === user?.uid && scheduleRoles.includes(userProfile?.role ?? "")} />
          {!meeting.cancelled_at && <p className="text-sm text-muted-foreground">Only current invitees can see this schedule. Teams controls admission to the call; the organizer should admit invited members from the lobby.</p>}
          {isEditable && editVersion === null && !confirmCancel && <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setEditVersion(meeting.version)}>Edit schedule and invitees</Button>
            <Button type="button" variant="outline" onClick={() => { cancel.reset(); setConfirmCancel(true); }}>Cancel meeting</Button>
          </div>}
          {isEditable && confirmCancel && <div className="space-y-3">
            <p>Cancel this meeting for everyone invited?</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={cancel.isPending} onClick={() => setConfirmCancel(false)}>Keep meeting</Button>
              <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate(meeting.version)}>{cancel.isPending ? "Cancelling…" : "Confirm cancellation"}</Button>
            </div>
            {cancel.isError && <p role="alert">{errorText(cancel.error, "Could not cancel this meeting.")}</p>}
          </div>}
        </CardContent>
      </Card>
      {isEditable && editVersion === meeting.version &&
        <MeetingEditor key={meeting.id + meeting.version} meeting={meeting} onClose={() => setEditVersion(null)} />}
      {isEditable && editVersion !== null && editVersion !== meeting.version &&
        <div className="space-y-2"><p role="alert">The meeting changed while you were editing.</p><Button type="button" onClick={() => setEditVersion(meeting.version)}>Reload editor</Button></div>}
    </>}
  </section>;
}

export function NewOnlineMeeting() {
  const { userProfile } = useAuth();
  return <section className="space-y-6">
    <BackButton href={route} label="Back to online meetings" />
    <PageHeading>Schedule online meeting</PageHeading>
    {scheduleRoles.includes(userProfile?.role ?? "") ? <MeetingEditor /> : <p>Your role cannot schedule online meetings.</p>}
  </section>;
}

function MeetingEditor({ meeting, onClose }: { meeting?: Schedule; onClose?: () => void }) {
  const { user, userProfile } = useAuth();
  const q = useQuery({
    queryKey: ["online-meetings", user?.uid, userProfile?.organizationId, "editor", meeting?.id, meeting?.version],
    queryFn: async () => {
      const client = getSupabase();
      const [candidates, invitees] = await Promise.all([
        client.rpc("online_meeting_invite_candidates"),
        meeting ? client.rpc("online_meeting_host_invitees", { meeting_id: meeting.id }) : Promise.resolve(null),
      ]);
      if (candidates.error) throw candidates.error;
      if (invitees?.error) throw invitees.error;
      if (meeting && invitees?.data == null) throw new Error("Meeting unavailable.");
      return { candidates: (candidates.data ?? []) as Candidate[], invitees: (invitees?.data ?? []) as string[] };
    },
  });
  return <Card>
    <CardHeader><CardTitle>{meeting ? "Edit online meeting" : "Meeting schedule"}</CardTitle></CardHeader>
    <CardContent>
      {q.isError ? <div className="space-y-3"><p role="alert">{errorText(q.error, "Could not load invite options.")}</p><Button type="button" variant="outline" onClick={() => void q.refetch()}>Retry</Button></div>
        : !q.data ? <p role="status">Loading invite options…</p>
        : <EditorForm {...q.data} meeting={meeting} onClose={onClose} />}
    </CardContent>
  </Card>;
}

function EditorForm({ candidates, invitees, meeting, onClose }: {
  candidates: Candidate[]; invitees: string[]; meeting?: Schedule; onClose?: () => void;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const [problem, setProblem] = useState("");
  const [search, setSearch] = useState("");
  const [values, setValues] = useState<MeetingValues>(() => {
    const start = Math.ceil((Date.now() + 15 * 60000) / (15 * 60000)) * (15 * 60000);
    return {
      title: meeting?.title ?? "", agenda: meeting?.agenda ?? "", invitees,
      teamsLink: meeting?.teams_join_url ?? "",
      start: localInput(new Date(meeting?.starts_at ?? start)),
      end: localInput(new Date(meeting?.ends_at ?? start + 30 * 60000)),
    };
  });
  const save = useMutation({
    mutationFn: async (input: { startsAt: string; endsAt: string }) => {
      const { data, error } = await getSupabase().rpc("save_teams_online_meeting", {
        meeting_id: meeting?.id ?? null, expected_version: meeting?.version ?? null,
        meeting_title: values.title.trim(), meeting_agenda: values.agenda,
        start_time: input.startsAt, end_time: input.endsAt, invited_members: values.invitees,
        teams_url: values.teamsLink.trim() || null,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: async id => {
      onClose?.();
      await queryClient.invalidateQueries({ queryKey: ["online-meetings", user?.uid] });
      if (!meeting) router.push(route + "/" + id);
    },
    onSettled: () => { inFlight.current = false; },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    setProblem("");
    const dateFromInput = (text: string, previous?: string) => {
      if (previous && localInput(new Date(previous)) === text) return new Date(previous);
      return new Date(text);
    };
    const start = dateFromInput(values.start, meeting?.starts_at);
    const end = dateFromInput(values.end, meeting?.ends_at);
    if (values.teamsLink.trim() && !teamsJoinUrl(values.teamsLink.trim())) { setProblem("Enter a valid HTTPS Microsoft Teams meeting link."); return; }
    if (!values.title.trim()) { setProblem("Enter a meeting title."); return; }
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
        localInput(start) !== values.start || localInput(end) !== values.end) {
      setProblem("Enter valid start and end times in your device’s time zone."); return;
    }
    if ((!meeting || start.toISOString() !== new Date(meeting.starts_at).toISOString()) && start.getTime() <= Date.now()) {
      setProblem("Choose a start time in the future."); return;
    }
    if (end <= start || end.getTime() <= Date.now() || end.getTime() - start.getTime() > 24 * 60 * 60000) {
      setProblem("Choose an end time after the start. Meetings can last up to 24 hours."); return;
    }
    inFlight.current = true;
    save.mutate({ startsAt: start.toISOString(), endsAt: end.toISOString() });
  }
  const shown = candidates.filter(candidate => candidate.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <form onSubmit={submit} className="space-y-5">
    <fieldset disabled={save.isPending} className="min-w-0 space-y-5">
      <div className="space-y-2">
        <Label htmlFor="online-title">Meeting title</Label>
        <Input id="online-title" className="min-h-11 text-base" required maxLength={160} value={values.title} onChange={e => setValues(v => ({...v, title: e.target.value}))} />
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2"><Label htmlFor="online-start">Start time</Label>
          <Input className="min-h-11 min-w-0 text-base" id="online-start" type="datetime-local" required value={values.start} onChange={e => setValues(v => ({...v, start: e.target.value}))} /></div>
        <div className="min-w-0 space-y-2"><Label htmlFor="online-end">End time</Label>
          <Input className="min-h-11 min-w-0 text-base" id="online-end" type="datetime-local" required value={values.end} onChange={e => setValues(v => ({...v, end: e.target.value}))} /></div>
      </div>
      <p className="text-muted-foreground">Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone} (your device).</p>
      <div className="space-y-2">
        <Label htmlFor="online-agenda">Agenda (optional)</Label>
        <Textarea id="online-agenda" className="text-base" rows={4} maxLength={4000} value={values.agenda} onChange={e => setValues(v => ({...v, agenda: e.target.value}))} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="online-teams-link">Microsoft Teams link (optional)</Label>
        <Input id="online-teams-link" type="url" className="text-base" maxLength={2048} placeholder="https://teams.microsoft.com/…" value={values.teamsLink} onChange={e=>setValues(v=>({...v,teamsLink:e.target.value}))} />
        <p className="text-sm text-muted-foreground">Paste a link from Teams, or save this schedule and use Create Teams meeting with a connected Microsoft account. Pasted links must be updated in Teams when the schedule changes. Replacing or removing a link here does not cancel the original call in Teams.</p>
      </div>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-medium">Invite workspace members</legend>
        <p className="text-sm text-muted-foreground">Invitees see the schedule in Online meetings. No email is sent. With no invitees, only you can see it.</p>
        <p role="status">{values.invitees.length} of 50 selected</p>
        {candidates.length === 0 ? <p>No eligible members in this workspace.</p> : <>
          <Label htmlFor="online-invite-search">Find a workspace member</Label>
          <Input className="min-h-11 text-base" id="online-invite-search" type="search" placeholder="Search by name" value={search} onChange={e => setSearch(e.target.value)} />
          {shown.length === 0 ? <p>No members match that search.</p> : <ul className="max-h-60 overflow-y-auto">
            {shown.map(candidate => {
              const selected = values.invitees.includes(candidate.id);
              return <li key={candidate.id}><label className="flex min-h-11 min-w-0 items-center gap-3 py-1">
                <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={selected}
                  disabled={!selected && values.invitees.length >= 50}
                  onChange={() => setValues(v => ({...v, invitees: v.invitees.includes(candidate.id) ? v.invitees.filter(id => id !== candidate.id) : [...v.invitees, candidate.id]}))} />
                <span className="[overflow-wrap:anywhere]">{candidate.name}</span>
              </label></li>;
            })}
          </ul>}
        </>}
      </fieldset>
    </fieldset>
    {(problem || save.isError) && <p role="alert">{problem || errorText(save.error, "Could not save this meeting.")}</p>}
    <div className="flex flex-wrap gap-2">
      <BackButton className="w-full sm:w-auto" href={route} label={meeting ? "Back to meeting details" : "Back to online meetings"} disabled={save.isPending} onClick={onClose} />
      <Button className="w-full sm:w-auto" type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : meeting ? "Save changes" : "Schedule meeting"}
      </Button>
    </div>
  </form>;
}

function TeamsMeetingControls({meeting,host}:{meeting:Schedule;host:boolean}) {
  const client=useQueryClient();
  const {user}=useAuth();
  const sync=useMutation({mutationFn:()=>teamsRequest("/api/meetings/"+meeting.id+"/teams","POST"),onSuccess:()=>client.invalidateQueries({queryKey:["online-meetings",user?.uid]})});
  const live=!meeting.cancelled_at&&Date.parse(meeting.ends_at)>Date.now();
  const stale=meeting.teams_managed&&meeting.teams_synced_version!==meeting.version;
  const url=teamsJoinUrl(meeting.teams_join_url);
  return <div className="space-y-3">
    {live&&url&&!stale&&<Button asChild><a href={url} target="_blank" rel="noopener noreferrer">Join Microsoft Teams</a></Button>}
    {live&&stale&&<p role="status">The schedule has changed. The host needs to sync Microsoft Teams before joining.</p>}
    {live&&!url&&!host&&<p role="status">The host has not added a Teams meeting link yet.</p>}
    {host&&((live&&(!url||meeting.teams_managed))||(!live&&meeting.cancelled_at&&meeting.teams_managed&&url))&&
      <Button type="button" variant="outline" disabled={sync.isPending} onClick={()=>sync.mutate()}>
        {sync.isPending?"Updating Teams…":meeting.cancelled_at?"Remove cancelled Teams room":meeting.teams_managed?"Sync Microsoft Teams":"Create Teams meeting"}
      </Button>}
    {host&&meeting.cancelled_at&&meeting.teams_managed&&url&&<p className="text-sm text-muted-foreground">The schedule is cancelled. Remove the Teams room to disable its existing link.</p>}
    {sync.isError&&<p role="alert">{sync.error instanceof Error?sync.error.message:"Teams could not be updated."}</p>}
    {live&&meeting.teams_managed&&<p className="text-sm text-muted-foreground">Changes to the schedule require Sync Microsoft Teams. Calendar invitations and emails are not sent.</p>}
  </div>;
}
