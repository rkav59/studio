"use client";

import type { Incident } from "@/lib/types";
import { db, getSupabase } from "@/lib/supabase/client";
import { createDoc, doc, getDoc } from "@/lib/supabase/records";

const DB_NAME = "sheiqpro-offline-v1";
const STORE = "incident-outbox";
const EVENT = "sheiqpro:outbox-changed";

export type PendingIncident = {
  id: string;
  userId: string;
  organizationId: string;
  payload: Omit<Incident, "id">;
  queuedAt: string;
  error?: string;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, result: (value: T) => void) => void,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(STORE, mode);
      let value: T;
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      action(tx.objectStore(STORE), result => { value = result; });
    });
  } finally {
    database.close();
  }
}

function changed() {
  window.dispatchEvent(new Event(EVENT));
}

export function onOutboxChanged(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

export async function pendingIncidents(userId: string, organizationId: string) {
  const all = await transaction<PendingIncident[]>("readonly", (store, result) => {
    const request = store.getAll();
    request.onsuccess = () => result(request.result);
  });
  return all.filter(item => item.userId === userId && item.organizationId === organizationId);
}

export async function queueIncident(item: PendingIncident) {
  await transaction<void>("readwrite", (store, result) => {
    const request = store.put(item);
    request.onsuccess = () => result(undefined);
  });
  changed();
}

async function removeIncident(id: string) {
  await transaction<void>("readwrite", (store, result) => {
    const request = store.delete(id);
    request.onsuccess = () => result(undefined);
  });
  changed();
}

let syncing = false;

/** Only synchronise the currently authenticated owner's outbox. IDs remain stable across retries. */
export async function syncPendingIncidents(userId: string, organizationId: string) {
  if (syncing || !navigator.onLine) return;
  syncing = true;
  try {
    for (const item of await pendingIncidents(userId, organizationId)) {
      let authenticatedUserId: string | undefined;
      try {
        const { data, error } = await getSupabase().auth.getSession();
        if (error) break;
        authenticatedUserId = data.session?.user.id;
      } catch { break; }
      if (authenticatedUserId !== userId) break;
      try {
        try {
          await createDoc(doc(db, "incidents", item.id), item.payload);
        } catch (cause) {
          // A lost response after a successful create is safe to retry: the
          // server rejects a duplicate, and a matching owned record proves delivery.
          if ((cause as Error).message !== "Record state conflict") throw cause;
          const existing = await getDoc(doc(db, "incidents", item.id));
          const data = existing.data();
          if (!existing.exists() || data.type !== item.payload.type ||
              data.timestamp !== item.payload.timestamp ||
              data.description !== item.payload.description) throw cause;
        }
        await removeIncident(item.id);
      } catch (cause) {
        // Preserve the report for a future retry, including server-side permission failures.
        await queueIncident({ ...item, error: (cause as Error).message || "Sync failed" });
        if (!navigator.onLine) break;
      }
    }
  } finally {
    syncing = false;
  }
}
