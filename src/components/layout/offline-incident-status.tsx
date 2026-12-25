"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CloudOff, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { incidentSyncMessage } from "@/lib/offline/incident-sync";
import { useAuth } from "@/contexts/auth-context";
import { onOutboxChanged, pendingIncidents, syncPendingIncidents, type PendingIncident } from "@/lib/offline/incident-outbox";

export function OfflineIncidentStatus() {
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();
  const [outbox, setOutbox] = useState<{ scope: string; reports: PendingIncident[]; unavailable: boolean }>();
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const owner = user?.uid;
  const organization = userProfile?.organizationId;
  const scope = owner && organization ? JSON.stringify([owner, organization]) : "";
  const currentOutbox = outbox?.scope === scope ? outbox : undefined;
  const pending = currentOutbox?.reports ?? [];

  const refresh = useCallback(async () => {
    if (!owner || !organization) return;
    try {
      setOutbox({ scope, reports: await pendingIncidents(owner, organization), unavailable: false });
    } catch {
      setOutbox(previous => ({
        scope,
        reports: previous?.scope === scope ? previous.reports : [],
        unavailable: true,
      }));
    }
  }, [owner, organization, scope]);

  const sync = useCallback(async () => {
    if (!owner || !organization || !navigator.onLine) return;
    setBusy(true);
    try {
      await syncPendingIncidents(owner, organization);
      await queryClient.invalidateQueries({ queryKey: ["incidents", owner] });
      setSyncFailed(false);
    } catch {
      setSyncFailed(true);
    } finally {
      await refresh();
      setBusy(false);
    }
  }, [owner, organization, queryClient, refresh]);

  useEffect(() => {
    setOnline(navigator.onLine);
    void refresh();
    const unlisten = onOutboxChanged(() => { void refresh(); });
    const goOnline = () => { setOnline(true); void sync(); };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    if (navigator.onLine) void sync();
    return () => {
      unlisten();
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [refresh, sync]);

  if (!scope || (online && !pending.length && !currentOutbox?.unavailable && !syncFailed)) return null;
  return (
    <section aria-label="Incident sync" className="min-w-0 space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-slate-800 [overflow-wrap:anywhere]">
      <div role="status" className="flex items-start gap-2">
        {online ? <AlertTriangle aria-hidden="true" className="size-5 shrink-0 text-amber-700" /> : <CloudOff aria-hidden="true" className="size-5 shrink-0 text-amber-700" />}
        <div className="min-w-0">
          <p>{online ? (busy ? "Syncing incident reports…" : "Incident sync") : "Offline. You can save incident reports on this device."}</p>
          {currentOutbox?.unavailable
            ? <p>This browser’s report queue is unavailable. Check browser storage and retry.</p>
            : pending.length > 0 && <p>{pending.length} {pending.length === 1 ? "report" : "reports"} saved on this device and awaiting sync.</p>}
          {syncFailed && <p>Sync could not start. Retry when connected.</p>}
        </div>
      </div>
      {pending.length > 0 && (
        <ul className="space-y-2">
          {pending.map(item => (
            <li key={item.id}>
              <Link className="inline-flex min-h-11 items-center underline focus-visible:ring-2 focus-visible:ring-blue-700" href={"/records/incidents/" + item.id}>
                <span>{item.payload.location} · {new Date(item.queuedAt).toLocaleString()}<br />{item.id}</span>
              </Link>
              <p>{incidentSyncMessage(item.error)}</p>
            </li>
          ))}
        </ul>
      )}
      {online && (
        <Button type="button" variant="outline" onClick={() => void sync()} disabled={busy} className="min-h-11">
          <RefreshCw className="mr-2 h-4 w-4" />{busy ? "Syncing…" : "Retry sync"}
        </Button>
      )}
    </section>
  );
}
