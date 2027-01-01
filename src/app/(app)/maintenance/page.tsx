"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { RecordAction } from "@/components/ui/record-action";
import { StatusBadge } from "@/components/ui/status-badge";
import { RecordName } from "@/components/ui/record-name";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BackButton } from "@/components/ui/back-button";

import { ModuleSections } from "@/components/ui/module-sections";
import { SearchField } from "@/components/ui/search-field";
import { PageHeading } from "@/components/ui/page-heading";


import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  assetHref, assetStatuses, loadMaintenanceAssets, loadMaintenanceWork, maintenanceError, maintenanceKinds,
  maintenancePath, saveMaintenanceAsset, uuidPattern, type AssetInput, type MaintenanceAsset,
} from "@/lib/supabase/maintenance";

const actionClass = "min-h-11 w-full whitespace-normal sm:w-auto";
const textFields = [
  { name: "asset_tag", label: "Asset tag", length: 60 },
  { name: "name", label: "Asset name", length: 160 },
  { name: "category", label: "Category", length: 100 },
  { name: "location", label: "Site or location", length: 160 },
  { name: "serial_number", label: "Serial number", length: 120, optional: true },
] as const;

export default function MaintenancePage() {
  return <Suspense fallback={<p role="status">Loading maintenance…</p>}><MaintenanceRoute /></Suspense>;
}

function MaintenanceRoute() {
  const { userProfile: profile } = useAuth();
  const selected = useSearchParams().get("asset");
  if (!profile) return <p role="status">Loading your workspace…</p>;
  return <AssetRegister key={`${profile.organizationId}/${profile.id}/${profile.role}/${selected ?? ""}`}
    profile={profile} selected={selected} />;
}

function AssetRegister({ profile, selected }: { profile: NonNullable<ReturnType<typeof useAuth>["userProfile"]>; selected: string | null }) {
  const cache = useQueryClient();
  const router = useRouter();
  const [search, setSearch] = useRegisterValue("maintenance/page:search", "");
  const [status, setStatus] = useRegisterValue("maintenance/page:status", "");
  const [dueOnly, setDueOnly] = useRegisterValue("maintenance/page:dueOnly", false);
  const [page, setPage] = useRegisterValue("maintenance/page:page", 0);
  const [edit, setEdit] = useState<"new" | MaintenanceAsset | null>(null);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const manager = profile.role === "admin" || profile.role === "she_officer";
  const scope = [profile.organizationId, profile.id, profile.role];
  const assetKey = ["maintenance-assets", ...scope];
  const assets = useQuery({ queryKey: assetKey, queryFn: () => loadMaintenanceAssets(profile.organizationId) });
  const asset = assets.data?.find(item => item.id === selected);
  const draft = edit && edit !== "new" ? edit : undefined;
  const today = format(new Date(), "yyyy-MM-dd");
  const due = (item: MaintenanceAsset) => item.status !== "retired" && !!item.next_service_on && item.next_service_on <= today;

  useEffect(() => {
    if (edit) heading.current?.focus();
    else if (trigger.current?.isConnected) trigger.current.focus();
  }, [edit]);

  const mutation = useMutation({
    mutationFn: (input: AssetInput) => saveMaintenanceAsset(input, draft),
    onSuccess: (id) => {
      setEdit(null);
      setNotice("Asset saved.");
      if (!selected) router.push(assetHref(id));
    },
    onSettled: () => cache.invalidateQueries({ queryKey: assetKey }),
  });

  function openForm(value: typeof edit, button?: HTMLButtonElement) {
    if (button) trigger.current = button;
    mutation.reset();
    setNotice("");
    setEdit(value);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key) ?? "").trim();
    mutation.mutate({
      asset_tag: get("asset_tag"), name: get("name"), category: get("category"), location: get("location"),
      serial_number: get("serial_number"), status: get("status") as AssetInput["status"],
      next_service_on: get("next_service_on") || null, notes: get("notes"),
    });
  }

  const all = assets.data ?? [];
  const term = search.toLowerCase().trim();
  const filtered = all.filter(item => (!status || item.status === status) && (!dueOnly || due(item))
    && (!term || [item.asset_tag, item.name, item.location, item.serial_number, item.category].some(value => value.toLowerCase().includes(term))));
  const visiblePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));

  return (
    <div className="min-w-0 space-y-6">
      {selected && <BackButton href={maintenancePath} label="Back to asset register" />}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <PageHeading>{asset?.name ?? "Asset maintenance"}</PageHeading>
          <p className="mt-1 text-sm text-muted-foreground">{asset ? `${asset.asset_tag} · ${asset.location}` : "Manage equipment and track maintenance work through Job Cards."}</p>
        </div>
        {!selected && manager && <Button className={actionClass} disabled={!!edit} onClick={event => openForm("new", event.currentTarget)}>Add asset</Button>}
        {asset && manager && <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <RecordAction action="edit" label={`Edit asset: ${asset.name}`} disabled={!!edit} onClick={event => openForm(asset, event.currentTarget)} />
          {asset.status !== "retired" && <Button asChild className={actionClass}>
            <Link href={`/job-cards/new?asset=${asset.id}`}>Create maintenance Job Card</Link>
          </Button>}
        </div>}
      </header>
      {asset && uuidPattern.test(asset.id) && <ModuleSections title="Asset sections" groups={[
        { title: "Asset history", links: [
          { href: "#asset-details-heading", label: "Asset details" },
          { href: "#asset-history-heading", label: "Maintenance Job Cards" },
        ] },
      ]} />}
      {!selected && <ModuleSections title="Asset Maintenance sections" groups={[
        { title: "Asset register", links: [
          { label: "Browse assets", href: "#assets-heading" },
          { label: "Asset form", href: "#asset-form-heading", hidden: !edit },
        ] },
      ]} />}
      {notice && <p role="status">{notice}</p>}
      {edit && <section aria-labelledby="asset-form-heading" className="min-w-0 space-y-4 rounded-[var(--radius)] border border-border bg-card p-5 sm:p-6">
        <header><h2 id="asset-form-heading" ref={heading} tabIndex={-1} className="type-title">{draft ? "Edit asset" : "Add asset"}</h2></header>
        <div>
          <form className="space-y-4" aria-labelledby="asset-form-heading" onSubmit={save}>
            <div className="grid gap-4 md:grid-cols-2">
              {textFields.map(field => <div key={field.name} className="min-w-0 space-y-2">
                <Label htmlFor={field.name}>{field.label}</Label>
                <Input id={field.name} name={field.name} className="h-11 text-base" maxLength={field.length}
                  required={!("optional" in field)} defaultValue={draft?.[field.name] ?? ""} />
              </div>)}
              <div className="space-y-2"><Label htmlFor="asset-status">Status</Label>
                <NativeSelect id="asset-status" name="status" defaultValue={draft?.status ?? "in_service"}>
                  {Object.entries(assetStatuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-2"><Label htmlFor="next_service_on">Next service date</Label>
                <Input id="next_service_on" name="next_service_on" type="date" className="h-11 text-base" defaultValue={draft?.next_service_on ?? ""} />
              </div>
            </div>
            <div className="space-y-2"><Label htmlFor="asset-notes">Notes</Label>
              <Textarea id="asset-notes" name="notes" className="text-base" maxLength={4000} defaultValue={draft?.notes} />
            </div>
            {mutation.isError && <p role="alert" className="break-words text-destructive">{maintenanceError(mutation.error, "Could not save this asset.")}</p>}
            <div className="form-actions">
              <Button className={actionClass} variant="outline" type="button" disabled={mutation.isPending} onClick={() => openForm(null)}>Cancel</Button>
              <Button className={actionClass} type="submit" disabled={mutation.isPending} loading={mutation.isPending} done={mutation.isSuccess}>{mutation.isPending ? "Saving…" : "Save asset"}</Button>
            </div>
          </form>
        </div>
      </section>}
      {assets.isPending && <p role="status">Loading assets…</p>}
      {assets.isError && <div role="alert"><p>Could not load assets.</p><Button variant="outline" onClick={() => void assets.refetch()}>Retry</Button></div>}
      {selected && assets.isSuccess && !asset && <p>Asset unavailable.</p>}
      {asset && <section className="min-w-0 space-y-4 border-t border-border pt-4">
        <h2 id="asset-details-heading" className="type-title scroll-mt-24">Asset details</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="font-medium">Status</dt><dd><StatusBadge>{assetStatuses[asset.status]}</StatusBadge></dd></div>
          <div><dt className="font-medium">Category</dt><dd>{asset.category}</dd></div>
          <div><dt className="font-medium">Serial number</dt><dd>{asset.serial_number || "—"}</dd></div>
          <div><dt className="font-medium">Next service date</dt><dd className="flex flex-wrap items-center gap-2 tabular-nums">{asset.next_service_on ? <time dateTime={asset.next_service_on}>{asset.next_service_on}</time> : "—"} {due(asset) && <StatusBadge tone="critical">Service due</StatusBadge>}</dd></div>
          {asset.notes && <div className="sm:col-span-2"><dt className="font-medium">Notes</dt><dd className="whitespace-pre-wrap">{asset.notes}</dd></div>}
        </dl>
      </section>}
      {asset && uuidPattern.test(asset.id) && <WorkHistory assetId={asset.id} profile={profile} manager={manager} />}
      {!selected && assets.isSuccess && <>
        <section aria-labelledby="assets-heading" className="space-y-4">
          <h2 id="assets-heading" className="type-title">Asset register</h2>
          <div role="group" aria-label="Asset filters" className="grid gap-3 border-y border-border py-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="asset-search">Search assets</Label>
              <SearchField placeholder="Search assets by name or reference" id="asset-search" className="h-11 text-base" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
            </div>
            <div className="space-y-2"><Label htmlFor="asset-status-filter">Asset status</Label>
              <NativeSelect id="asset-status-filter" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
                <option value="">All statuses</option>
                {Object.entries(assetStatuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </NativeSelect>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm tabular-nums sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={dueOnly} onChange={event => { setDueOnly(event.target.checked); setPage(0); }} />
              Service due only ({all.filter(due).length})
            </label>
          </div>
          {filtered.length ? <p role="status" className="text-sm text-muted-foreground tabular-nums">{filtered.length} matching assets</p> : assets.isSuccess && <div className="flex flex-wrap items-center gap-2">{all.length ? <Button variant="outline" onClick={() => { setSearch(""); setStatus(""); setDueOnly(false); setPage(0); }}>Clear filters</Button> : manager ? <Button onClick={event => openForm("new", event.currentTarget)}>Add asset</Button> : <Link className="ui-text-link" href="/settings#guide">Open guide</Link>}</div>}
          {filtered.length > 0 && (
  <Table stacked aria-label="Asset register" scrollLabel="Asset register table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]" className="min-w-[620px]">
    <TableHeader><TableRow><TableHead scope="col">Asset</TableHead><TableHead scope="col">Tag and category</TableHead><TableHead scope="col">Location</TableHead><TableHead scope="col">Status</TableHead></TableRow></TableHeader>
    <TableBody>{filtered.slice(visiblePage * 20, visiblePage * 20 + 20).map(item => <TableRow key={item.id}>
  <th scope="row" role="rowheader" className="min-w-40 p-4 text-left align-top font-medium [overflow-wrap:anywhere]"><RecordName href={assetHref(item.id)}>{item.name}</RecordName></th>
  <TableCell mobileLabel="Tag and category" className="align-top [overflow-wrap:anywhere]"><p>{item.asset_tag}</p><p>{item.category}</p></TableCell>
  <TableCell mobileLabel="Location" className="align-top [overflow-wrap:anywhere]">{item.location}</TableCell>
  <TableCell mobileLabel="Status" className="align-top"><div className="flex flex-wrap gap-2"><StatusBadge>{assetStatuses[item.status]}</StatusBadge>{due(item) && <StatusBadge tone="critical">Service due</StatusBadge>}</div></TableCell>
</TableRow>)}</TableBody>
  </Table>
)}
          {filtered.length > 20 && <Pagination page={visiblePage} count={filtered.length} onChange={setPage} />}
        </section>
      </>}
    </div>
  );
}

function Pagination({ page, count, onChange }: { page: number; count: number; onChange: (page: number) => void }) {
  return <div className="flex flex-wrap items-center gap-2">
    <span className="text-sm text-muted-foreground tabular-nums">Page {page + 1} of {Math.ceil(count / 20)}</span>
    <Button variant="outline" className="min-h-11" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button>
    <Button variant="outline" className="min-h-11" disabled={(page + 1) * 20 >= count} onClick={() => onChange(page + 1)}>Next</Button>
  </div>;
}

function WorkHistory({ assetId, profile, manager }: {
  assetId: string; profile: NonNullable<ReturnType<typeof useAuth>["userProfile"]>; manager: boolean;
}) {
  const [page, setPage] = useState(0);
  const history = useQuery({
    queryKey: ["maintenance-work", profile.organizationId, profile.id, assetId, page],
    queryFn: () => loadMaintenanceWork(profile.organizationId, assetId, page),
  });
  return <section className="min-w-0 space-y-4 border-t border-border pt-4">
    <h2 id="asset-history-heading" className="type-title scroll-mt-24">Maintenance Job Cards</h2>
    {history.isPending && <p role="status">Loading Job Cards…</p>}
    {history.isError && <div role="alert"><p>Could not load maintenance work.</p><Button variant="outline" onClick={() => void history.refetch()}>Retry</Button></div>}
    {history.data && <>
      {history.data.count === 0 && <p className="text-sm text-muted-foreground">No Job Cards linked to this asset.</p>}
      <ul className="divide-y divide-border border-y border-border">
        {history.data.rows.map(work => <li key={work.job_card_id} className="space-y-2 [overflow-wrap:anywhere] py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-medium">{work.card_number}</h3>
            <StatusBadge>{work.status}</StatusBadge>{work.removed_at && " · Card deleted"}
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">{maintenanceKinds[work.kind]} · <time dateTime={work.work_at}>{format(new Date(work.work_at), "PPP")}</time></p>
          {manager && work.card_owner_id === profile.id && !work.removed_at && <Button asChild variant="outline" className={actionClass}>
            <Link href={`/job-cards/edit/${encodeURIComponent(work.job_card_id)}`}>Open Job Card</Link>
          </Button>}
        </li>)}
      </ul>
      {(page > 0 || history.data.count > 20) && <Pagination page={page} count={history.data.count} onChange={setPage} />}
    </>}
  </section>;
}

