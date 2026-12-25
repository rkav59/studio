"use client";

import { syncIncidentItems, type PendingIncident } from "./incident-sync";
export type { PendingIncident } from "./incident-sync";
import { db, getSupabase } from "@/lib/supabase/client";
import { createDoc, doc, getDoc } from "@/lib/supabase/records";

const DB_NAME = "sheiqpro-offline-v1";
const STORE = "incident-outbox";
const EVENT = "sheiqpro:outbox-changed";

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

let inFlightSync: Promise<void> | null = null;

/** Only synchronise the currently authenticated owner's outbox. IDs remain stable across retries. */
export async function syncPendingIncidents(userId: string, organizationId: string) {
  // A background sync may have taken its outbox snapshot before a new report was
  // queued. Wait for it, then take a fresh snapshot for this caller.
  while (inFlightSync) {
    // A failed attempt must not prevent another caller from retrying.
    await inFlightSync.catch(() => undefined);
  }
  if (!navigator.onLine) return;
  const work = (async () => syncIncidentItems(await pendingIncidents(userId, organizationId), userId, organizationId, {
    isOnline: () => navigator.onLine,
    currentUserId: async () => {
      const { data, error } = await getSupabase().auth.getSession();
      if (error) throw error;
      return data.session?.user.id;
    },
    create: item => createDoc(doc(db, "incidents", item.id), item.payload),
    read: async item => {
      const existing = await getDoc(doc(db, "incidents", item.id));
      return existing.exists() ? existing.data() : null;
    },
    remove: itemId => removeIncident(itemId),
    markError: async (item, error) => {
      await transaction<void>("readwrite", (store, result) => {
        const request = store.get(item.id);
        request.onsuccess = () => {
          // Another tab may have synced and removed this report.
          if (request.result) store.put({ ...request.result, error });
          result(undefined);
        };
      });
      changed();
    },
  }))();
  inFlightSync = work;
  try {
    await work;
  } finally {
    if (inFlightSync === work) inFlightSync = null;
  }
}
