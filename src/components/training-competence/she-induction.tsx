"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/ui/status-badge";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { useBillingPlan } from "@/lib/billing/use-billing-plan";
import { db } from "@/lib/supabase/client";
import { genericInductionGuide, inductionAudiences, inductionBookingStatuses, type InductionBooking, type InductionGuide, type InductionSession } from "@/lib/she-induction";
import { DEVELOPER_ORGANIZATION_ID } from "@/lib/billing/developer-organization";
import { BackButton } from "@/components/ui/back-button";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";
import { Button } from "@/components/ui/button";
import { NativeField as Field } from "@/components/ui/native-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChatMarkdown } from "@/components/mimo/markdown";
import { RecordDocument } from "@/components/records/record-document";


const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
async function rpc(name: string, input: Record<string, unknown>) { const { data, error } = await db.client.rpc(name, input); if (error) throw new Error(error.message); return data; }
type Officer = { id: string; name: string };

function GuideSource({ guide }: { guide: InductionGuide }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <div className="space-y-2"><Button type="button" variant="outline" loading={busy} className="w-full sm:w-auto" onClick={async () => {
    setBusy(true); setError("");
    try { const { data, error } = await db.client.storage.from("she-induction-guides").createSignedUrl(guide.source_path, 60); if (error || !data?.signedUrl) throw new Error("The original guide is unavailable. Check that the upload completed."); const a = document.createElement("a"); a.href = data.signedUrl; a.target = "_blank"; a.rel = "noopener noreferrer"; a.click(); } catch (error) { setError(error instanceof Error ? error.message : "The original guide could not be opened."); } finally { setBusy(false); }
  }}>Open original uploaded guide</Button>{error && <p role="alert" className="text-sm">{error}</p>}</div>;
}

function BookingForm({ sessions, busy, initialCompany, initialSession, contractorId, save }: { sessions: InductionSession[]; busy: boolean; initialCompany: string; initialSession: string; contractorId: string; save: (id: string, input: Record<string, unknown>) => Promise<void> }) {
  const id = useRef(crypto.randomUUID());
  const [audience, setAudience] = useState(initialCompany ? "Contractor" : "New employee");
  const available = sessions.filter(s => s.status === "Open" && Date.parse(s.starts_at) > Date.now() && s.reserved_seats < s.capacity);
  const defaultSession = available.some(session => session.id === initialSession)
    ? initialSession : available.length === 1 ? available[0].id : "";
  return <form aria-label="SHE induction booking form" onSubmit={e => {
    e.preventDefault(); if (busy) return;
    const form = new FormData(e.currentTarget);
    if (!available.some(session => session.id === value(form, "sessionId"))) return;
    void save(id.current, { audience, participants: value(form, "participants").split(/\r?\n/).map(n => n.trim()).filter(Boolean), company: value(form, "company"), contractorId: audience === "Contractor" ? contractorId : "", sessionId: value(form, "sessionId"), notes: value(form, "notes") }).catch(() => {});
  }}><fieldset disabled={busy} className="grid min-w-0 gap-5">
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Field label="Induction audience"><NativeSelect value={audience} onChange={e => setAudience(e.target.value)}>{inductionAudiences.map(a => <option key={a}>{a}</option>)}</NativeSelect></Field>
      <Field label="Company / department"><Input name="company" required={audience === "Contractor"} maxLength={500} defaultValue={initialCompany} className="min-h-12 text-base"/></Field>
      <div className="sm:col-span-2"><Field label="Choose a scheduled SHE induction session"><NativeSelect name="sessionId" required defaultValue={defaultSession}><option value="">Select an available session</option>{available.map(s => <option key={s.id} value={s.id}>{new Date(s.starts_at).toLocaleString()} - {s.location} - {s.officer_name} - {s.capacity - s.reserved_seats} seats available</option>)}</NativeSelect></Field></div>
    </div>
    {!available.length && <p className="text-sm text-muted-foreground">No scheduled sessions with available seats are listed. Ask a SHE Officer to publish a session.</p>}
    <Field label="Participant names (one per line, up to 100)"><Textarea name="participants" required maxLength={16100} className="min-h-36 text-base"/></Field>
    <p className="text-sm text-muted-foreground">Use a distinct name or approved reference for each attendee. Include language or access arrangements in the note; do not enter private medical information.</p>
    <Field label="Booking notes / required arrangements"><Textarea name="notes" maxLength={4000} className="min-h-24 text-base"/></Field>
    <div className="form-actions"><Button type="submit" disabled={!available.length} loading={busy} className="w-full sm:w-auto sm:justify-self-start">Request SHE induction</Button></div>
    <p className="text-sm">A requested or acknowledged booking is not a confirmed appointment. The SHE Officer must confirm the session.</p>
  </fieldset></form>;
}

function BookingActions({ booking, busy, userId, role, act }: { booking: InductionBooking; busy: boolean; userId: string; role: string; act: (row: InductionBooking, action: string, input: Record<string, unknown>) => Promise<void> }) {
  const officer = role === "she_officer" && (!booking.officer_id || booking.officer_id === userId);
  const pending = ["Requested", "Acknowledged"].includes(booking.status);
  const cancel = ["Requested", "Acknowledged", "Confirmed"].includes(booking.status) && (booking.requested_by === userId || officer);
  if (!cancel && !(officer && (pending || booking.status === "Confirmed"))) return null;
  return <form aria-label="SHE Officer booking actions" onSubmit={e => {
    e.preventDefault(); if (busy) return;
    const action = (e.nativeEvent as SubmitEvent).submitter instanceof HTMLButtonElement ? ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value : "";
    const form = new FormData(e.currentTarget);
    const input = { comment: value(form, "comment"), ...(action === "complete" ? { attendance: form.getAll("attendance") } : {}) };
    void act(booking, action, input).catch(() => {});
  }}><fieldset disabled={busy} className="grid min-w-0 gap-4">
    <h3 className="font-semibold">{officer ? "SHE Officer response" : "Manage your request"}</h3>
    {officer && pending && <p className="text-sm">Confirm the scheduled session on {new Date(booking.requested_at).toLocaleString()} at {booking.location}. Its published time, duration and guide are preserved.</p>}
    {officer && booking.status === "Confirmed" && <fieldset className="space-y-2"><legend className="text-sm font-medium">Actual attendance (record after the session ends)</legend>{booking.participant_names.map(name => <label key={name} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="attendance" value={name}/>{name}</label>)}<p className="text-sm text-muted-foreground">Unchecked participants are recorded as not attended. Reading a guide does not mark attendance automatically.</p></fieldset>}
    <Field label="Response / attendance note"><Textarea name="comment" required maxLength={4000} className="min-h-24 text-base"/></Field>
    <div className="form-actions">{officer && booking.status === "Requested" && <Button type="submit" value="acknowledge" variant="outline" className="w-full sm:w-auto">Acknowledge booking</Button>}{officer && pending && <><Button type="submit" value="confirm" className="w-full sm:w-auto">Confirm booking</Button><Button type="submit" value="decline" variant="outline" className="w-full sm:w-auto">Decline booking</Button></>}{officer && booking.status === "Confirmed" && <Button type="submit" value="complete" className="w-full sm:w-auto">Record attendance and complete</Button>}{cancel && <Button type="submit" value="cancel" variant="outline" className="w-full sm:w-auto">Cancel booking</Button>}</div>
  </fieldset></form>;
}

function GuideEditor({ guide, busy, save }: { guide: InductionGuide; busy: boolean; save: (guide: InductionGuide, input: { title: string; content: string; publish: boolean }) => Promise<void> }) {
  const [title, setTitle] = useState(guide.title), [content, setContent] = useState(guide.content), [error, setError] = useState("");
  const reviewId = useId();
  return <form aria-label="Review custom induction guide" onSubmit={e => {
    e.preventDefault(); if (busy) return;
    const publish = (e.nativeEvent as SubmitEvent).submitter instanceof HTMLButtonElement && ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value === "publish";
    if (publish && !new FormData(e.currentTarget).has("reviewed")) { (e.currentTarget.elements.namedItem("reviewed") as HTMLInputElement)?.focus(); setError("Review the draft against the uploaded source and confirm the review before publishing."); return; }
    setError(""); void save(guide, { title, content, publish }).catch(() => {});
  }}><fieldset disabled={busy} className="grid min-w-0 gap-4">
    <Field label="Guide title"><Input value={title} onChange={e => setTitle(e.target.value)} required maxLength={200} className="min-h-12 text-base"/></Field>
    <Field label="Reviewed guide content (Markdown)"><Textarea value={content} onChange={e => setContent(e.target.value)} required minLength={100} maxLength={60000} className="min-h-72 text-base"/></Field>
    <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" name="reviewed" aria-invalid={!!error} aria-describedby={error ? reviewId : undefined} onChange={() => setError("")} className="mt-1"/>I checked the guide against the source and verified site-specific arrangements and missing information before publication.</label>
    {error && <p id={reviewId} role="alert">{error}</p>}
    <div className="form-actions"><Button variant="outline" type="submit" value="draft" className="w-full sm:w-auto">Save reviewed draft</Button><Button type="submit" value="publish" className="w-full sm:w-auto">Publish built-in guide</Button></div>
  </fieldset></form>;
}

function SessionForm({ guides, busy, save }: { guides: InductionGuide[]; busy: boolean; save: (id: string, input: Record<string, unknown>) => Promise<void> }) {
  const id = useRef(crypto.randomUUID());
  return <form aria-label="Schedule SHE induction session" onSubmit={e => { e.preventDefault(); if (busy) return; const form = new FormData(e.currentTarget); void save(id.current, { startsAt: new Date(value(form, "startsAt")).toISOString(), durationMinutes: Number(value(form, "duration")), capacity: Number(value(form, "capacity")), location: value(form, "location"), notes: value(form, "notes"), guideId: value(form, "guideId") }).catch(() => {}); }}><fieldset disabled={busy} className="grid min-w-0 gap-4"><div className="grid min-w-0 gap-4 sm:grid-cols-2">
    <Field label="Session date and time (your local time)"><Input name="startsAt" type="datetime-local" required className="min-h-12 text-base"/></Field><Field label="Session location / meeting arrangement"><Input name="location" required maxLength={500} className="min-h-12 text-base"/></Field>
    <Field label="Session duration in minutes"><Input name="duration" type="number" required min="15" max="480" step="1" defaultValue="60" className="min-h-12 text-base"/></Field><Field label="Seat limit"><Input name="capacity" type="number" required min="1" max="100" step="1" defaultValue="20" className="min-h-12 text-base"/></Field>
    <Field label="Published induction guide"><NativeSelect name="guideId"><option value="">Generic SHE Induction (Starter included)</option>{guides.filter(g => g.status === "published").map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</NativeSelect></Field></div><Field label="Session instructions"><Textarea name="notes" maxLength={4000} className="min-h-24 text-base"/></Field><p className="text-sm text-muted-foreground">The time, location and guide are fixed once published. To change a session, cancel it and publish a replacement; existing booking histories are retained.</p><div className="form-actions"><Button type="submit" loading={busy} className="w-full sm:w-auto sm:justify-self-start">Publish scheduled session</Button></div></fieldset></form>;
}

export function SheInductionWorkspace() {
  const { user, userProfile } = useAuth(); const plan = useBillingPlan(); const cache = useQueryClient();
  const [panel, setPanel] = useState<"bookings" | "request" | "guides" | "sessions">("bookings"), [company, setCompany] = useState(""), [search, setSearch] = useRegisterValue("training-competence/she-induction:search", ""), [status, setStatus] = useRegisterValue("training-competence/she-induction:status", ""), [notice, setNotice] = useState(""), [chosenSession, setChosenSession] = useState(""), [sessionFormVersion, setSessionFormVersion] = useState(0);
  const generationId = useRef<string | null>(null), lock = useRef(false);
  const [linkedContractor, setLinkedContractor] = useState("");
  const manager = ["admin", "she_officer"].includes(userProfile?.role ?? "");
  const canCustom = manager && (userProfile?.organizationId === DEVELOPER_ORGANIZATION_ID || !plan.blocksStarterBulkExport);
  useEffect(() => { const params = new URLSearchParams(window.location.search); if (params.get("book") === "contractor") { setCompany(params.get("company")?.slice(0, 500) ?? ""); setLinkedContractor(params.get("contractor")?.slice(0, 200) ?? ""); setPanel("request"); } }, []);
  const key = ["she-induction", user?.uid, userProfile?.organizationId];
  const records = useQuery({ queryKey: key, enabled: !!user && !!userProfile && userProfile.role !== "visitor", refetchOnWindowFocus: false,
    queryFn: async () => {
      const [officers, guidesResponse, sessionsResponse] = await Promise.all([rpc("she_induction_officers", {}), db.client.from("she_induction_guides").select("*").eq("organization_id", userProfile!.organizationId).order("created_at", { ascending: false }), db.client.from("she_induction_sessions").select("*").eq("organization_id", userProfile!.organizationId).order("starts_at", { ascending: false })]);
      if (guidesResponse.error) throw new Error(guidesResponse.error.message);
      if (sessionsResponse.error) throw new Error(sessionsResponse.error.message);
      const bookings: InductionBooking[] = [];
      for (let offset = 0; ; offset += 500) { const { data, error } = await db.client.from("she_induction_bookings").select("*").eq("organization_id", userProfile!.organizationId).order("requested_at", { ascending: false }).order("id").range(offset, offset + 499); if (error) throw new Error(error.message); bookings.push(...data as InductionBooking[]); if (data.length < 500) break; }
      return { officers: officers as Officer[], guides: guidesResponse.data as InductionGuide[], sessions: sessionsResponse.data as InductionSession[], bookings };
    },
  });
  const mutation = useMutation({ mutationFn: async (operation: () => Promise<unknown>) => operation(), onSuccess: async () => { setNotice("SHE induction records saved."); await Promise.all([cache.invalidateQueries({ queryKey: key }), cache.invalidateQueries({ queryKey: ["she-induction-attention"] })]); } });
  useEffect(() => {
    if (!records.data) return;
    const params = new URLSearchParams(window.location.search), booking = params.get("booking"), guide = params.get("guide"), session = params.get("session"), id = booking ?? guide ?? session;
    if (!id) return;
    setPanel(guide ? "guides" : session ? "sessions" : "bookings");
    const frame = requestAnimationFrame(() => { const target = document.getElementById(id); if (target instanceof HTMLDetailsElement) target.open = true; target?.scrollIntoView({ block: "start" }); });
    return () => cancelAnimationFrame(frame);
  }, [records.data]);
  async function run(operation: () => Promise<unknown>) { if (lock.current) return; lock.current = true; setNotice(""); try { await mutation.mutateAsync(operation); } finally { lock.current = false; } }
  const book = async (id: string, input: Record<string, unknown>) => { if (lock.current) return; await run(() => rpc("request_she_induction", { booking_id: id, input })); setPanel("bookings"); };
  const act = async (row: InductionBooking, action: string, input: Record<string, unknown>) => run(() => rpc("change_she_induction_booking", { booking_id: row.id, expected_version: row.version, action, input }));
  const review = async (guide: InductionGuide, input: { title: string; content: string; publish: boolean }) => run(() => rpc("review_she_induction_guide", { guide_id: guide.id, expected_version: guide.version, ...input }));
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!canCustom || mutation.isPending) return;
    const element = e.currentTarget, form = new FormData(element); generationId.current ??= crypto.randomUUID(); form.set("id", generationId.current);
    void run(async () => { const { data } = await db.client.auth.getSession(); if (!data.session) throw new Error("Sign in again to generate a guide."); const response = await fetch("/api/she-induction/guides", { method: "POST", headers: { Authorization: "Bearer " + data.session.access_token }, body: form }); const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "The custom guide could not be generated."); generationId.current = null; element.reset(); }).catch(() => {});
  }
  const matching = records.data?.bookings.filter(b => (!status || b.status === status) && [b.id, b.requester_name, b.audience, b.company, b.location, ...b.participant_names].join(" ").toLowerCase().includes(search.toLowerCase())) ?? [];
  const busy = mutation.isPending;
  return <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 [overflow-wrap:anywhere]">
    <BackButton href="/training-competence" label="Back to Training & Competence"/>
    <PageHeading>SHE Induction</PageHeading>
    <p className="text-muted-foreground">Choose a session scheduled by the SHE Officer for employees, visitors or contractors. The SHE Officer acknowledges and confirms bookings, then records actual attendance.</p>
    <ModuleSections title="SHE Induction sections" groups={[
      { title: "Bookings and sessions", links: ([
        ["bookings", "Bookings"], ["sessions", "Scheduled sessions"], ["request", "Book SHE induction"],
      ] as const).map(([id, label]) => ({ label, current: panel === id, disabled: busy, onSelect: () => setPanel(id) })) },
      { title: "Training material", links: [
        { label: "Induction guides", current: panel === "guides", disabled: busy, onSelect: () => setPanel("guides") },
      ] },
    ]} />
    {records.isSuccess && <Button variant="outline" onClick={() => void records.refetch()} disabled={busy} className="w-full sm:w-auto">Refresh sessions and bookings</Button>}
    {notice && <p role="status" className="rounded-lg bg-muted p-4">{notice}</p>}
    {mutation.isError && <div role="alert" className="space-y-3"><p>{mutation.error.message} Unsaved form entries are retained.</p><Button variant="outline" onClick={() => void records.refetch()}>Refresh saved induction records</Button></div>}
    {records.isPending && userProfile?.role !== "visitor" && <p role="status">Loading induction bookings and guides.</p>}
    {userProfile?.role === "visitor" && <p>Your role cannot access induction bookings. Ask your host to book your visit.</p>}
    {records.isError && <div role="alert" className="space-y-3"><p>Induction records could not be loaded: {records.error.message}</p><Button variant="outline" onClick={() => void records.refetch()}>Retry loading induction records</Button></div>}
    {records.isSuccess && userProfile?.role !== "visitor" && <>
      {panel === "request" && <Card><CardHeader><CardTitle role="heading" aria-level={2}>Book a scheduled induction session</CardTitle></CardHeader><CardContent><BookingForm sessions={records.data.sessions} busy={busy} initialCompany={company} initialSession={chosenSession} contractorId={linkedContractor} save={book}/></CardContent></Card>}
      {panel === "sessions" && <>
        {userProfile?.role === "she_officer" && <Card><CardHeader><CardTitle role="heading" aria-level={2}>Schedule an induction session</CardTitle></CardHeader><CardContent><SessionForm key={sessionFormVersion} guides={records.data.guides} busy={busy} save={async (id, input) => { if (lock.current) return; await run(() => rpc("schedule_she_induction", { session_id: id, input })); setSessionFormVersion(v => v + 1); }}/></CardContent></Card>}
        <Card><CardHeader><CardTitle role="heading" aria-level={2}>Published sessions</CardTitle></CardHeader><CardContent className="space-y-4">{!records.data.sessions.length && <p>No induction sessions are scheduled yet. A SHE Officer must publish a session before users can book.</p>}{records.data.sessions.map(s => <article key={s.id} id={s.id} className="app-card min-w-0 space-y-3 rounded-xl bg-card p-4"><h2 className="font-semibold">{new Date(s.starts_at).toLocaleString()} - {s.location}</h2><p className="text-sm"><StatusBadge>{s.status}</StatusBadge> � {s.duration_minutes} minutes � SHE Officer: {s.officer_name} � {s.capacity - s.reserved_seats} of {s.capacity} seats available</p><p className="whitespace-pre-wrap text-sm">{s.notes}</p><p className="text-sm">Guide: {s.guide_title}</p>{s.status === "Open" && Date.parse(s.starts_at) > Date.now() && s.capacity > s.reserved_seats && <Button onClick={() => { setChosenSession(s.id); setPanel("request"); }} disabled={busy} className="w-full sm:w-auto">Book this session</Button>}{(userProfile?.role === "admin" || (userProfile?.role === "she_officer" && s.officer_id === user?.uid)) && s.status === "Open" && <form onSubmit={e => { e.preventDefault(); const form = new FormData(e.currentTarget); if (!busy) void run(() => rpc("cancel_she_induction_session", { session_id: s.id, reason: value(form, "reason") })).catch(() => {}); }} className="space-y-3"><Field label="Session cancellation reason"><Input name="reason" required maxLength={4000} disabled={busy} className="min-h-12 text-base"/></Field><div className="form-actions"><Button variant="outline" type="submit" disabled={busy} className="w-full sm:w-auto">Cancel session and its pending bookings</Button></div></form>}</article>)}</CardContent></Card>
      </>}
      {panel === "bookings" && <Card><CardHeader><CardTitle role="heading" aria-level={2}>Booking register and SHE Officer responses</CardTitle></CardHeader><CardContent className="space-y-5">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2"><Field label="Search SHE induction bookings"><Input placeholder="Search attendee, company, location or booking reference" value={search} onChange={e => setSearch(e.target.value)} className="min-h-12 text-base"/></Field><Field label="Booking status"><NativeSelect value={status} onChange={e => setStatus(e.target.value)}><option value="">All booking statuses</option>{inductionBookingStatuses.map(s => <option key={s}>{s}</option>)}</NativeSelect></Field></div>
        <p role="status" className="text-sm text-muted-foreground tabular-nums">{matching.length} matching bookings</p>
        {!matching.length && <p className="py-6 text-muted-foreground">{records.data.bookings.length ? "No bookings match these filters." : "No induction bookings yet. Request a session to begin."}</p>}
        {matching.map(b => <details key={b.id} id={b.id} className="min-w-0 space-y-5 border-b border-border py-4"><summary className="min-h-11 cursor-pointer rounded-lg px-2 py-2 hover:bg-muted focus-visible:outline focus-visible:outline-ring"><span className="font-semibold">{b.audience}: {b.participant_names.join(", ")}</span><span className="mt-1 block text-sm"><StatusBadge>{b.status}</StatusBadge> � {new Date(b.confirmed_at ?? b.requested_at).toLocaleString()} � {b.location}</span></summary><div className="space-y-5"><p className="text-sm">SHE Officer: {b.officer_name ?? "Awaiting assignment"}. Requested by: {b.requester_name}.</p><RecordDocument category="she_induction_bookings" id={b.id} data={{ title: "SHE induction - " + b.participant_names.join(", "), status: b.status, audience: b.audience, company: b.company, participantNames: b.participant_names, requestedAt: b.requested_at, confirmedAt: b.confirmed_at, durationMinutes: b.duration_minutes, location: b.location, notes: b.notes, officerName: b.officer_name, attendance: b.attendance, notAttended: b.status === "Completed" ? b.participant_names.filter(n => !b.attendance.includes(n)) : [], bookingHistory: b.history }}/>{b.guide_snapshot && <details className="rounded-lg bg-background p-4"><summary className="min-h-11 cursor-pointer font-medium">Session guide: {b.guide_title}</summary><ChatMarkdown text={b.guide_snapshot}/></details>}<BookingActions key={b.id + ":" + b.version} booking={b} busy={busy} userId={user!.uid} role={userProfile!.role} act={act}/></div></details>)}
      </CardContent></Card>}
      {panel === "guides" && <>
        <Card><CardHeader><CardTitle role="heading" aria-level={2}>Generic SHE Induction guide - included on Starter</CardTitle></CardHeader><CardContent><ChatMarkdown text={genericInductionGuide}/></CardContent></Card>
        <Card><CardHeader><CardTitle role="heading" aria-level={2}>Custom built-in induction guides</CardTitle></CardHeader><CardContent className="space-y-5">
          {manager && !canCustom && <p className="text-sm text-muted-foreground">Starter includes the generic guide. Custom AI guides require Professional or Business. If plan access is still loading or unavailable, retry after it is verified.</p>}
          {canCustom && <form onSubmit={upload} aria-label="Upload custom induction guide"><fieldset disabled={busy} className="grid min-w-0 gap-4"><Field label="Custom guide title"><Input name="title" required maxLength={200} className="min-h-12 text-base"/></Field><Field label="Source induction guide (PDF, DOCX, PPTX, TXT or Markdown; maximum 3 MB)"><Input name="source" type="file" accept=".pdf,.docx,.pptx,.txt,.md" required onChange={() => { generationId.current = null; }} className="min-h-12 text-base"/></Field><p className="text-sm text-muted-foreground">AI creates a built-in draft from the source. Review it against the original, complete missing site details and publish it before using it for confirmed sessions. Large source text must be split rather than silently truncated.</p><div className="form-actions"><Button type="submit" loading={busy} className="w-full sm:w-auto sm:justify-self-start">Upload and generate custom guide</Button></div></fieldset></form>}
          {!records.data.guides.length && <p className="text-sm text-muted-foreground">No custom guides are available. The generic guide can be used now.</p>}
          {records.data.guides.map(g => <details key={g.id} id={g.id} className="min-w-0 space-y-4 rounded-xl bg-muted p-4"><summary className="min-h-11 cursor-pointer font-medium">{g.title} - {g.status}</summary><p className="text-sm">Source: {g.source_filename}. Version: {g.version}.</p>{manager && <GuideSource guide={g}/>} {g.review_notes && <p className="whitespace-pre-wrap text-sm">Review notes: {g.review_notes}</p>}{manager && canCustom && g.status === "draft" ? <GuideEditor key={g.id + ":" + g.version} guide={g} busy={busy} save={review}/> : g.content ? <ChatMarkdown text={g.content}/> : <p className="text-sm">{g.status === "failed" ? "Generation failed. Retry the original upload with the same source." : "The guide is being prepared. Refresh saved records shortly."}</p>}</details>)}
        </CardContent></Card>
      </>}
    </>}
  </div>;
}

