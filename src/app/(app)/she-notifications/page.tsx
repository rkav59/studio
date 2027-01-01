"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


import { useDeferredValue, useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import Link from "next/link";
import { noticeHref } from "@/lib/resource-links";
import { StatusBadge } from "@/components/ui/status-badge";
import { SearchField } from "@/components/ui/search-field";
import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { UserProfile } from "@/lib/types";
import {
  archiveNotice, canManageNotices, canPublishNotices, listNotices, noticeCategories, noticeError,
  noticePriorities, publishNotice, type NoticeInput,
} from "@/lib/supabase/she-notices";

const touchButton = "min-h-11 w-full whitespace-normal sm:w-auto";

export default function SheNotificationsPage() {
  const { userProfile: profile } = useAuth();
  if (!profile) return <p role="status">Loading your workspace…</p>;
  return <NoticeBoard key={`${profile.organizationId}/${profile.id}/${profile.role}`} profile={profile} />;
}

function NoticeBoard({ profile }: { profile: UserProfile }) {
  const cache = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null);
  const [category, setCategory] = useRegisterValue("she-notifications/page:category", "");
  const [search, setSearch] = useRegisterValue("she-notifications/page:search", "");
  const [page, setPage] = useRegisterValue("she-notifications/page:page", 0);
  const [status, setStatus] = useState("");
  const formHeading = useRef<HTMLHeadingElement>(null);
  const composeButton = useRef<HTMLButtonElement>(null);
  const boardHeading = useRef<HTMLHeadingElement>(null);
  const deferredSearch = useDeferredValue(search);
  const scope = ["she-notices", profile.organizationId];
  const canPublish = canPublishNotices(profile.role);
  const canManage = canManageNotices(profile.role);
  const feed = useQuery({
    queryKey: [...scope, profile.id, profile.role, "board", category, deferredSearch, page],
    queryFn: () => listNotices(profile.organizationId, page, category, deferredSearch),
  });

  useEffect(() => {
    if (composing) formHeading.current?.focus();
  }, [composing]);

  const publish = useMutation({
    mutationFn: (form: FormData) => {
      const title = String(form.get("title") ?? "").trim();
      const message = String(form.get("message") ?? "").trim();
      if (!title || !message) throw new Error("Enter a title and message.");
      return publishNotice({
        title, message, category: String(form.get("category")) as NoticeInput["category"],
        priority: String(form.get("priority")) as NoticeInput["priority"],
      });
    },
    onSuccess: async () => {
      setComposing(false);
      setCategory("");
      setSearch("");
      setPage(0);
      setStatus("SHE notice published to your organisation.");
      await cache.invalidateQueries({ queryKey: scope });
      boardHeading.current?.focus();
    },
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveNotice(profile.organizationId, id),
    onSuccess: async () => {
      setConfirmArchive(null);
      setStatus("Notice archived.");
      if (page && feed.data?.rows.length === 1) setPage(page - 1);
      await cache.invalidateQueries({ queryKey: scope });
      boardHeading.current?.focus();
    },
    onError: () => { void cache.invalidateQueries({ queryKey: scope }); },
  });

  function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    publish.mutate(new FormData(event.currentTarget));
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <PageHeading>SHE notifications</PageHeading>
          <p className="mt-1 text-sm text-muted-foreground">Share safety, health and environmental updates within your organisation.</p>
        </div>
        {canPublish && <Button ref={composeButton} className={touchButton} aria-expanded={composing} aria-controls={composing ? "notice-composer-panel" : undefined} disabled={composing} onClick={() => {
          setStatus("");
          publish.reset();
          setComposing(true);
        }}>Post a SHE notice</Button>}
      </header>
      <ModuleSections title="SHE notifications sections" groups={[
        { title: "Organisation notices", links: [
          { label: "Browse organisation notices", href: "#notices-heading" },
          { label: "Post a SHE notice", hidden: !canPublish, disabled: composing, onSelect: () => {
            setStatus("");
            publish.reset();
            setComposing(true);
          } },
        ] },
      ]} />
      {status && <p role="status" className="text-sm">{status}</p>}
      {composing && <section id="notice-composer-panel" aria-labelledby="notice-composer" className="min-w-0 space-y-4 rounded-[var(--radius)] border border-border bg-card p-5 sm:p-6">
        <header><h2 ref={formHeading} tabIndex={-1} id="notice-composer" className="type-title">New SHE notice</h2></header>
        <div>
          <form onSubmit={handlePublish} aria-labelledby="notice-composer" className="space-y-4">
            <p className="text-sm text-muted-foreground">Everyone in your organisation can read this notice. For incident updates, share operational information and omit personal or medical details.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="notice-category">Category</Label>
                <NativeSelect id="notice-category" name="category" defaultValue="" required>
                  <option value="" disabled>Select a category</option>
                  {Object.entries(noticeCategories).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notice-priority">Priority</Label>
                <NativeSelect id="notice-priority" name="priority" defaultValue="routine">
                  {Object.entries(noticePriorities).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-2"><Label htmlFor="notice-title">Title</Label>
              <Input id="notice-title" name="title" className="h-11 text-base" maxLength={160} required />
            </div>
            <div className="space-y-2"><Label htmlFor="notice-message">Message</Label>
              <Textarea id="notice-message" name="message" className="text-base" rows={6} maxLength={8000} required />
            </div>
            {publish.isError && <p role="alert" className="text-sm text-destructive">{noticeError(publish.error, "Could not publish this notice.")}</p>}
            <div className="form-actions">
              <Button type="button" variant="outline" className={touchButton} disabled={publish.isPending} onClick={() => {
                setComposing(false);
                requestAnimationFrame(() => composeButton.current?.focus());
              }}>Cancel</Button>
              <Button type="submit" className={touchButton} disabled={publish.isPending} loading={publish.isPending} done={publish.isSuccess}>{publish.isPending ? "Publishing…" : "Publish notice"}</Button>
            </div>
          </form>
        </div>
      </section>}
      <section aria-labelledby="notices-heading" className="space-y-4">
        <h2 ref={boardHeading} tabIndex={-1} id="notices-heading" className="type-title">Organisation notices</h2>
        <div role="group" aria-label="Notice filters" className="grid gap-3 border-y border-border py-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="notice-search">Search notices</Label>
            <SearchField placeholder="Search notices by title or message" id="notice-search" className="h-11 text-base" value={search} maxLength={160} onChange={event => { setSearch(event.target.value); setPage(0); }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notice-category-filter">Filter by category</Label>
            <NativeSelect id="notice-category-filter" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}>
              <option value="">All categories</option>
              {Object.entries(noticeCategories).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
            </NativeSelect>
          </div>
        </div>
        {feed.isPending && <p role="status">Loading SHE notices…</p>}
        {feed.isError && <div role="alert" className="space-y-2"><p>Could not load SHE notices.</p><Button variant="outline" onClick={() => void feed.refetch()}>Retry</Button></div>}
        {archive.isError && <p role="alert" className="text-sm text-destructive">{noticeError(archive.error, "Could not archive this notice.")}</p>}
        {feed.data && <>
          <p role="status" className="text-sm text-muted-foreground tabular-nums">
            {feed.data.count === 0 ? (category || deferredSearch ? "No notices match these filters." : "No SHE notices have been published.") :
              `${feed.data.count} ${feed.data.count === 1 ? "notice" : "notices"}`}
          </p>
          {(category || search) && <Button variant="link" onClick={() => { setSearch(""); setCategory(""); setPage(0); }}>Clear notice filters</Button>}
          <ul className="divide-y divide-border border-y border-border">{feed.data.rows.map(notice => (
            <li key={notice.id} className="min-w-0 space-y-3 py-4 [overflow-wrap:anywhere]"><article className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge tone="neutral">{noticeCategories[notice.category]}</StatusBadge>
                  {notice.priority !== "routine" && <StatusBadge tone={notice.priority === "urgent" ? "critical" : "warning"}>{noticePriorities[notice.priority]}</StatusBadge>}
                </div>
                <h3 className="type-title"><Link className="ui-text-link ui-record-link" href={noticeHref(notice.id)}>{notice.title}</Link></h3>
                <p className="text-sm text-muted-foreground">
                  {notice.author?.display_name?.trim() || "SHE team"} · <time className="tabular-nums" dateTime={notice.published_at}>{new Date(notice.published_at).toLocaleString()}</time>
                </p>
                <p className="whitespace-pre-wrap">{notice.message}</p>
              </article>{(canManage || (canPublish && notice.author_id === profile.id)) && (
                confirmArchive === notice.id
                  ? <div className="space-y-2 rounded-xl bg-muted p-4">
                    <p className="text-sm">Archive this notice and remove it from the organisation feed?</p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="destructive" className={touchButton} disabled={archive.isPending} onClick={() => archive.mutate(notice.id)}>Confirm archive</Button>
                      <Button variant="outline" className={touchButton} disabled={archive.isPending} onClick={() => setConfirmArchive(null)}>Cancel archive</Button>
                    </div>
                  </div>
                  : <Button variant="ghost" className={touchButton} disabled={archive.isPending} onClick={() => {
                    setStatus("");
                    archive.reset();
                    setConfirmArchive(notice.id);
                  }}>Archive notice</Button>
              )}</li>
          ))}</ul>
          {(page > 0 || feed.data.count > 15) && <div className="flex flex-wrap gap-2">
            <span className="self-center text-sm text-muted-foreground tabular-nums">Page {page + 1}</span>
            <Button variant="outline" className="min-h-11" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button variant="outline" className="min-h-11" disabled={(page + 1) * 15 >= feed.data.count} onClick={() => setPage(page + 1)}>Next</Button>
          </div>}
        </>}
      </section>
    </div>
  );
}

