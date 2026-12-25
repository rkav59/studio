import type { Incident } from "../types";
import { spillResponsesMatch } from "../spill-response";

export type PendingIncident = {
  id: string;
  userId: string;
  organizationId: string;
  payload: Omit<Incident, "id">;
  queuedAt: string;
  error?: string;
};

export const INCIDENT_SYNC_CONFLICT = "Record state conflict";

export function incidentSyncMessage(error?: string) {
  if (error === INCIDENT_SYNC_CONFLICT) {
    return "Sync conflict. A different server record has this ID. Your local report is still saved. Contact your SHE officer with the report ID.";
  }
  return error
    ? "Sync failed. Your report is still saved on this device. Check your connection and retry sync."
    : "Awaiting sync";
}

export type SyncAdapter = {
  currentUserId: () => Promise<string | undefined>;
  create: (item: PendingIncident) => Promise<void>;
  read: (item: PendingIncident) => Promise<Partial<Incident> | null>;
  remove: (id: string) => Promise<void>;
  markError: (item: PendingIncident, message: string) => Promise<void>;
  isOnline: () => boolean;
};

/** Deliver only the current owner's queued creations; never replace an existing record. */
export async function syncIncidentItems(
  items: PendingIncident[],
  userId: string,
  organizationId: string,
  adapter: SyncAdapter,
): Promise<void> {
  for (const item of items) {
    if (!adapter.isOnline()) break;
    if (item.userId !== userId || item.organizationId !== organizationId) continue;
    let activeUser: string | undefined;
    try { activeUser = await adapter.currentUserId(); }
    catch { break; }
    if (activeUser !== userId) break;
    try {
      try {
        await adapter.create(item);
      } catch (cause) {
        if ((cause as Error).message !== INCIDENT_SYNC_CONFLICT) throw cause;
        const existing = await adapter.read(item);
        if (!existing || existing.userId !== item.userId ||
            existing.organizationId !== item.organizationId ||
            existing.type !== item.payload.type || existing.location !== item.payload.location ||
            existing.timestamp !== item.payload.timestamp ||
            existing.description !== item.payload.description ||
            !spillResponsesMatch(existing.spillResponse, item.payload.spillResponse)) throw cause;
      }
      await adapter.remove(item.id);
    } catch (cause) {
      await adapter.markError(item, (cause as Error).message || "Sync failed");
    }
  }
}
