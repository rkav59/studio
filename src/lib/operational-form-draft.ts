import { decode, encode, Timestamp } from "@/lib/supabase/serialization";

const lifetime = 24 * 60 * 60 * 1000;
const maxSize = 256_000;

export function operationalDraftKey(workspace: string, user: string, form: string) {
  return ["sheiqpro", "form-draft-v1", workspace, user, form].map(encodeURIComponent).join(":");
}

export function encodeOperationalDraft(values: object, now = Date.now()) {
  const raw = JSON.stringify({ savedAt: now, values: encode(values) });
  if (raw.length > maxSize) throw new Error("Draft exceeds the browser storage limit.");
  return raw;
}

function restoreDates(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate();
  if (Array.isArray(value)) return value.map(restoreDates);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, restoreDates(item)]));
  }
  return value;
}

export function readOperationalDraft(raw: string | null, now = Date.now()) {
  if (!raw || raw.length > maxSize) return null;
  try {
    const { savedAt, values } = JSON.parse(raw);
    if (!Number.isFinite(savedAt) || savedAt > now || now - savedAt >= lifetime ||
        !values || typeof values !== "object" || Array.isArray(values)) return null;
    return restoreDates(decode(values)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
