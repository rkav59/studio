"use client";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";


import { Suspense, useDeferredValue, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, orderBy, query } from "@/lib/supabase/records";
import { canStart, displayDate, investigationPath, listInvestigations, messageFor, startInvestigation, statuses } from "@/lib/supabase/investigations";
import { MimoReportRegister } from "@/components/risk-management/mimo-report-register";
import type { Incident } from "@/lib/types";

const selectStyle = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function focusInvestigationSummary(node: HTMLHeadingElement | null) {
  node?.focus();
}

export default function InvestigationsPage() {
  return (
    <Suspense fallback={<p role="status">Loading investigations…</p>}>
      <InvestigationRegister />
    </Suspense>
  );
}

function InvestigationRegister() {
  const params = useSearchParams();
  const source = params.get("incident") ?? "";
  const view = params.get("view") === "mimo" ? "mimo" : "investigations";
  return <InvestigationList key={source+view} source={source} view={view} />;
}

function InvestigationList({ source, view }: { source: string; view: "mimo" | "investigations" }) {
  const { userProfile: profile } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(0);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(!!source);
  const scope = [profile?.organizationId, profile?.id, profile?.role];
  const list = useQuery({
    queryKey: ["investigations", ...scope, page, status, deferredSearch],
    enabled: view === "investigations" && !!profile && profile.role !== "visitor",
    queryFn: () => listInvestigations(page, status, deferredSearch),
  });
  const preview = list.data?.rows.find(row => row.id === previewId);
  const incidents = useQuery({
    queryKey: ["investigation-source-incidents", ...scope],
    enabled: showCreate && !!profile && canStart(profile.role),
    queryFn: async () => (await getDocs(query(collection(db, "incidents"), orderBy("timestamp", "desc"))))
      .docs.map(row => ({ ...row.data(), id: row.id }) as Incident),
  });
  const create = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => startInvestigation(id, title),
    onSuccess: id => router.push(`${investigationPath}/${id}`),
  });

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate({ id: String(data.get("incident")), title: String(data.get("title")).trim() });
  }

  if (!profile) return <p role="status">Loading your workspace…</p>;
  if (profile.role === "visitor") return <p>Investigations are restricted to authorised team members.</p>;

  return (
    <div className="min-w-0 space-y-6">
      <BackButton href="/risk-management/incidents" label="Back to incident log" />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <PageHeading className="">Incident investigations</PageHeading>
          <p className="mt-1 text-sm text-muted-foreground">Track findings, review decisions and follow-up actions.</p>
        </div>
        {view === "investigations" && canStart(profile.role) && (
          <Button className="min-h-11 w-full sm:w-auto" aria-expanded={showCreate} onClick={() => setShowCreate(value => !value)}>
            {showCreate ? "Cancel new investigation" : "New investigation"}
          </Button>
        )}
      </header>

      <nav aria-label="Investigation sections" className="flex flex-wrap gap-2">
        <Button asChild variant={view==="investigations"?"default":"outline"}><Link href={investigationPath} aria-current={view==="investigations"?"page":undefined}>Investigations</Link></Button>
        <Button asChild variant={view==="mimo"?"default":"outline"}><Link href={investigationPath+"?view=mimo"} aria-current={view==="mimo"?"page":undefined}>Mimo reports</Link></Button>
      </nav>
      {view==="mimo"?<MimoReportRegister key={scope.join(":")} />:<>

      {showCreate && canStart(profile.role) && (
        <section aria-labelledby="start-investigation" className="space-y-4 border-y border-border py-4">
          <h2 id="start-investigation" className="text-lg font-semibold">Start an investigation</h2>
            <form className="space-y-4" onSubmit={handleCreate}>
              {incidents.isPending && <p role="status">Loading your incidents…</p>}
              {incidents.isError && <p role="alert">{messageFor(incidents.error)}</p>}
              {incidents.data?.length === 0 && <p>Log an incident before starting an investigation.</p>}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="incident">Incident from your log</Label>
                  <select key={incidents.isSuccess ? "ready" : "loading"} id="incident" name="incident" className={selectStyle}
                    defaultValue={incidents.data?.some(incident => incident.id === source) ? source : ""} required>
                    <option value="" disabled>Select an incident</option>
                    {incidents.data?.map(incident => <option key={incident.id} value={incident.id}>{incident.spillResponse ? "Environmental spill" : incident.type} · {incident.description.slice(0, 80)}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="investigation-title">Investigation title</Label>
                  <Input id="investigation-title" name="title" className="h-11 text-base" maxLength={180} required />
                </div>
              </div>
              {create.isError && <p role="alert" className="break-words text-destructive">{messageFor(create.error)}</p>}
              <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={create.isPending || !incidents.data?.length} loading={create.isPending}>Start or open investigation</Button>
            </form>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="investigation-search">Search by title</Label>
          <Input placeholder="Search investigations by title" id="investigation-search" className="h-11 text-base" value={search} maxLength={180} onChange={event => { setSearch(event.target.value); setPage(0); setPreviewId(null); }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="investigation-status">Status</Label>
          <select id="investigation-status" className={selectStyle} value={status} onChange={event => { setStatus(event.target.value); setPage(0); setPreviewId(null); }}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>
      {list.isPending && <p role="status">Loading investigations…</p>}
      {list.isError && <p role="alert">{messageFor(list.error)} <Button variant="outline" onClick={() => list.refetch()}>Retry</Button></p>}
      {list.data && (
        <section aria-label="Investigation results" className="space-y-3">
          <p role="status" className="text-sm text-muted-foreground">{list.data.count} {list.data.count === 1 ? "investigation" : "investigations"}</p>
          {list.data.rows.length === 0 && <p>No investigations match these filters.</p>}
          <div className={preview ? "grid min-w-0 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "min-w-0"}>
          {preview && (
            <section id="investigation-summary" aria-labelledby="investigation-summary-title" className="min-w-0 space-y-2 border-y border-border py-3 xl:col-start-2 xl:row-start-1 xl:border-y-0 xl:border-l xl:pl-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">IN-{preview.number}</p>
                <Button size="sm" variant="ghost" onClick={() => {
                  document.getElementById(`preview-investigation-${preview.id}`)?.focus();
                  setPreviewId(null);
                }}>Close summary</Button>
              </div>
              <h2 key={preview.id} id="investigation-summary-title" ref={focusInvestigationSummary} tabIndex={-1} className="break-words text-lg font-semibold">{preview.title}</h2>
              <p className="break-words">{preview.incident.type} · {preview.incident.location}</p>
              <p className="text-sm text-muted-foreground">{preview.due_date ? `Due ${displayDate(preview.due_date)}` : "No due date"}</p>
              <Badge variant="secondary">{statuses[preview.status]}</Badge>
              <div><Button asChild className="min-h-11 w-full sm:w-auto"><Link href={`${investigationPath}/${preview.id}`}>Open investigation</Link></Button></div>
            </section>
          )}
          <ul className="min-w-0 divide-y divide-border border-y border-border xl:col-start-1 xl:row-start-1">
          {list.data.rows.map(row => (
            <li key={row.id} className="flex min-w-0 flex-wrap items-center gap-x-2">
              <Link href={`${investigationPath}/${row.id}`} className="grid min-w-0 flex-1 basis-56 gap-2 px-2 py-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[1fr_auto]">
                <div className="min-w-0 break-words">
                  <p className="text-xs text-muted-foreground">IN-{row.number} · {row.incident.type}</p>
                  <h2 className="font-semibold">{row.title}</h2>
                  <p className="text-sm text-muted-foreground">{row.incident.location}</p>
                </div>
                <div className="space-y-1 sm:text-right">
                  <Badge variant="secondary">{statuses[row.status]}</Badge>
                  {row.due_date && <p className="text-xs text-muted-foreground">Due {displayDate(row.due_date)}</p>}
                </div>
              </Link>
              <Button id={`preview-investigation-${row.id}`} size="sm" variant="ghost" className="min-h-11" aria-label={`Preview ${row.title}`} aria-expanded={preview?.id === row.id} aria-controls={preview?.id === row.id ? "investigation-summary" : undefined} onClick={() => setPreviewId(row.id)}>Preview</Button>
            </li>
          ))}
          </ul>
          </div>
          {(page > 0 || list.data.count > 20) && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="min-h-11" disabled={page === 0} onClick={() => { setPage(page - 1); setPreviewId(null); }}>Previous</Button>
              <Button variant="outline" className="min-h-11" disabled={(page + 1) * 20 >= list.data.count} onClick={() => { setPage(page + 1); setPreviewId(null); }}>Next</Button>
            </div>
          )}
        </section>
      )}
      </>}
    </div>
  );
}

