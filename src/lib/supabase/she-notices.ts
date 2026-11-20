import type { UserRole } from "@/lib/types";
import { db } from "./client";

export const sheNoticePath = "/she-notifications";
export const noticeCategories = {
  incident: "Incident alert",
  toolbox_talk: "Toolbox talk",
  lototo: "LOTOTO",
  safety: "Safety alert",
  environment: "Environmental notice",
  other: "Other SHE notice",
};

export const noticePriorities = { routine: "Routine", important: "Important", urgent: "Urgent" };

export type NoticeInput = {
  title: string;
  message: string;
  category: keyof typeof noticeCategories;
  priority: keyof typeof noticePriorities;
};

export type NoticeSummary = Omit<NoticeInput, "message"> & { id: string; published_at: string };
export type Notice = NoticeSummary & {
  message: string;
  author_id: string;
  author: { display_name: string } | null;
};

export const canManageNotices = (role: UserRole) => role === "admin" || role === "she_officer";
export const canPublishNotices = (role: UserRole) => canManageNotices(role) || role === "she_rep";

const notices = () => db.client.from("she_notices");

export async function recentNotices(organizationId: string) {
  const { data, error } = await notices().select("id,title,category,priority,published_at")
    .eq("organization_id", organizationId).eq("archived", false)
    .order("published_at", { ascending: false }).order("id").limit(3);
  if (error) throw error;
  return data as NoticeSummary[];
}

export async function listNotices(organizationId: string, page: number, category: string, search: string) {
  let query = notices().select("id,title,message,category,priority,published_at,author_id,author:profiles!she_notices_author_id_fkey(display_name)", { count: "exact" })
    .eq("organization_id", organizationId).eq("archived", false)
    .order("published_at", { ascending: false }).order("id").range(page * 15, page * 15 + 14);
  if (category) query = query.eq("category", category);
  if (search.trim()) query = query.ilike("title", `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`);
  const { data, count, error } = await query;
  if (error) throw error;
  return { rows: data as unknown as Notice[], count: count ?? 0 };
}

export async function publishNotice(input: NoticeInput) {
  const { error } = await notices().insert(input);
  if (error) throw error;
}

export async function archiveNotice(organizationId: string, id: string) {
  const { data, error } = await notices().update({ archived: true })
    .eq("organization_id", organizationId).eq("id", id).eq("archived", false).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The notice was already archived or is no longer editable.");
}

export function noticeError(error: unknown, fallback: string) {
  return typeof error === "object" && error !== null && "message" in error && typeof error.message === "string" ? error.message : fallback;
}
