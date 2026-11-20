import { db } from "./client";
import type { Incident, UserRole } from "@/lib/types";

export const investigationPath = "/risk-management/investigations";
export const statuses = { open: "Open", review: "In review", approved: "Approved", closed: "Closed" };
export const entryLabels = {
  timeline: "Timeline event", witness: "Witness statement", why: "Why",
  fishbone: "Fishbone cause", corrective: "Corrective action", preventive: "Preventive action", evidence: "Evidence",
};
export const fishboneCategories = ["People", "Equipment", "Methods", "Materials", "Environment", "Measurement"];
export const evidenceTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "video/mp4"];

export type EntryKind = keyof typeof entryLabels;
export type Investigation = {
  id: string; number: number; incident_id: string;
  incident: Pick<Incident, "type" | "description" | "location" | "timestamp" | "severityLevel">;
  created_by: string; lead_id: string; reviewer_id: string | null;
  title: string; findings: string; due_date: string | null; status: keyof typeof statuses;
  version: number; updated_at: string;
};
export type Entry = {
  id: string; kind: EntryKind; title: string; details: string; occurred_at: string | null;
  assignee_id: string | null; due_date: string | null; completed_at: string | null;
  verification: string | null; position: number | null; object_path: string | null;
};
export type AuditEntry = { id: number; actor_id: string; event: string; note: string; created_at: string };
export type Member = { id: string; display_name: string; email: string; role: UserRole };
export const isManager = (role: UserRole) => role === "admin" || role === "she_officer";
export const canStart = (role: UserRole) => isManager(role) || role === "she_rep";
export const canReview = (role: UserRole) => isManager(role) || role === "authorizer";

export function memberName(members: Member[], id: string | null) {
  if (!id) return "Unassigned";
  const member = members.find(person => person.id === id);
  return member ? member.display_name || member.email : "Former or inactive member";
}

export async function listInvestigations(page: number, status: string, search: string) {
  let query = db.client.from("incident_investigations")
    .select("id,number,title,status,due_date,incident,lead_id", { count: "exact" })
    .order("created_at", { ascending: false }).order("id")
    .range(page * 20, page * 20 + 19);
  if (status) query = query.eq("status", status);
  if (search.trim()) query = query.ilike("title", `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error, count } = await query;
  if (error) throw error;
  return {
    rows: data as Pick<Investigation, "id" | "number" | "title" | "status" | "due_date" | "incident" | "lead_id">[],
    count: count ?? 0,
  };
}

export async function getInvestigation(id: string) {
  const { data, error } = await db.client.from("incident_investigations").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Investigation | null;
}

export async function listMembers(organizationId: string) {
  const members: Member[] = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await db.client.from("profiles")
      .select("id,display_name,email,role").eq("organization_id", organizationId)
      .order("display_name").order("id").range(offset, offset + 249);
    if (error) throw error;
    members.push(...data as Member[]);
    if (data.length < 250) return members;
  }
}

type HistoryTables = { investigation_entries: Entry; investigation_audit: AuditEntry };

export async function listInvestigationHistory<Table extends keyof HistoryTables>(id: string, table: Table) {
  const entries: HistoryTables[Table][] = [];
  for (let offset = 0; ; offset += 250) {
    const query = db.client.from(table).select("*").eq("investigation_id", id).range(offset, offset + 249);
    const ordered = table === "investigation_audit"
      ? query.order("id", { ascending: false })
      : query.order("created_at").order("id");
    const { data, error } = await ordered;
    if (error) throw error;
    entries.push(...data as HistoryTables[Table][]);
    if (data.length < 250) return entries;
  }
}

export async function startInvestigation(incidentId: string, title: string) {
  const { data, error } = await db.client.rpc("start_incident_investigation", {
    source_id: incidentId, investigation_title: title,
  });
  if (error) throw error;
  return data as string;
}

export type InvestigationCommand = "overview" | "add" | "edit" | "remove" | "complete" | "submit" | "withdraw" | "approve" | "return" | "close";

export async function changeInvestigation(item: Investigation, command: InvestigationCommand, payload: Record<string, unknown> = {}) {
  const { error } = await db.client.rpc("change_incident_investigation", {
    target: item.id, expected_version: item.version, command, payload,
  });
  if (error) throw error;
}

const evidenceBucket = () => db.client.storage.from("investigation-evidence");

export async function attachEvidence(item: Investigation, userId: string, file: File, details: string) {
  if (!evidenceTypes.includes(file.type) || file.size === 0 || file.size > 10 * 1024 * 1024) {
    throw new Error("Choose a PDF, JPEG, PNG, WebP, text or MP4 file up to 10 MB.");
  }
  const path = `${item.id}/${userId}/${crypto.randomUUID()}`;
  const { error } = await evidenceBucket().upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  try {
    await changeInvestigation(item, "add", { kind: "evidence", title: file.name.slice(0, 240), details, object_path: path });
  } catch (error) {
    // A lost response can follow a committed registration. Storage policies protect registered evidence.
    await evidenceBucket().remove([path]).catch(() => {});
    throw error;
  }
}

export async function downloadEvidence(entry: Entry) {
  if (!entry.object_path) return;
  const { data, error } = await evidenceBucket().createSignedUrl(entry.object_path, 60, { download: entry.title });
  if (error) throw error;
  const link = document.createElement("a");
  link.href = data.signedUrl;
  link.click();
}

export function messageFor(error: unknown) {
  if (typeof error === "object" && error && "message" in error && typeof error.message === "string") return error.message;
  return "The request failed. Try again.";
}

export function displayDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.valueOf())) return "—";
  return value.length === 10 ? date.toLocaleDateString() : date.toLocaleString();
}
