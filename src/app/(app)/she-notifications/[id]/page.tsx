"use client";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { noticeCategories, noticePriorities } from "@/lib/supabase/she-notices";
import type { NoticeSummary } from "@/lib/supabase/she-notices";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeading } from "@/components/ui/page-heading";
export default function NoticeDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, userProfile } = useAuth();
  const notice = useQuery({
    queryKey: ["she-notice", user?.uid, userProfile?.organizationId, id], enabled: !!user && !!userProfile, retry: false,
    queryFn: async () => {
      const { data, error } = await db.client.from("she_notices").select("id,title,message,category,priority,published_at").eq("organization_id", userProfile!.organizationId).eq("id", id).eq("archived", false).maybeSingle();
      if (error) throw error;
      if (!data) throw Error("This notice is unavailable or you do not have access.");
      return data as NoticeSummary;
    },
  });
  return <div className="mx-auto max-w-4xl space-y-5">
    <BackButton href="/she-notifications" label="Back to SHE notifications" />
    {notice.isPending ? <p role="status">Loading notice…</p> : notice.isError ? <div role="alert"><p>{notice.error.message}</p><Button onClick={() => void notice.refetch()}>Retry</Button></div> : <article className="app-card min-w-0 space-y-5 rounded-[var(--radius)] bg-card p-5 sm:p-6">
      <PageHeading>{notice.data.title}</PageHeading>
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
        <StatusBadge tone="neutral">{noticeCategories[notice.data.category]}</StatusBadge>
        <StatusBadge tone={notice.data.priority === "urgent" ? "critical" : notice.data.priority === "important" ? "warning" : "neutral"}>{noticePriorities[notice.data.priority]}</StatusBadge>
        <time dateTime={notice.data.published_at} className="text-sm text-muted-foreground tabular-nums">{new Date(notice.data.published_at).toLocaleString()}</time>
      </div>
      <p className="type-body max-w-prose whitespace-pre-wrap [overflow-wrap:anywhere]">{notice.data.message}</p>
    </article>}
  </div>;
}
