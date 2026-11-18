"use client";

import type { Incident } from "@/lib/types";
import { db, getSupabase } from "@/lib/supabase/client";
import { doc, setDoc } from "@/lib/supabase/records";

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
  action: (store: IDBObjectStore, resolve: (value: T) => void, reject: (error: unknown) => void) => void,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(STORE, mode);
      tx.onerror = () => reject(tx.error);
      action(tx.objectStore(STORE), resolve, reject);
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
  const all = await transaction<PendingIncident[]>("readonly", (store, resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return all.filter(item => item.userId === userId && item.organizationId === organizationId);
}

export async function queueIncident(item: PendingIncident) {
  await transaction<void>("readwrite", (store, resolve, reject) => {
    const request = store.put(item);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  changed();
}

async function removeIncident(id: string) {
  await transaction<void>("readwrite", (store, resolve, reject) => {
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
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
      const { data: { user }, error } = await getSupabase().auth.getUser();
      if (error || user?.id !== userId) break;
      try {
        await setDoc(doc(db, "incidents", item.id), item.payload);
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
