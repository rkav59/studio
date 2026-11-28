"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CloudOff, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { onOutboxChanged, pendingIncidents, syncPendingIncidents, type PendingIncident } from "@/lib/offline/incident-outbox";

export function OfflineIncidentStatus() {
  const { user, userProfile } = useAuth();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<PendingIncident[]>([]);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const owner = user?.uid;
  const organization = userProfile?.organizationId;

  const refresh = useCallback(async () => {
    if (!owner || !organization) { setPending([]); return; }
    try { setPending(await pendingIncidents(owner, organization)); }
    catch { setPending([]); }
  }, [owner, organization]);

  const sync = useCallback(async () => {
    if (!owner || !organization || !navigator.onLine) return;
    setBusy(true);
    try {
      await syncPendingIncidents(owner, organization);
      await queryClient.invalidateQueries({ queryKey: ["incidents", owner] });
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

  if (online && !pending.length) return null;
  const errors = pending.filter(item => item.error).length;
  return (
    <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-slate-800">
      {online ? <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" /> : <CloudOff className="h-5 w-5 shrink-0 text-amber-700" />}
      <span className="flex-1 min-w-48">
        {online ? "Connection restored." : "Offline."} {pending.length} incident, near miss or hazard report{pending.length === 1 ? "" : "s"} saved on this device and awaiting sync.
        {errors > 0 && ` ${errors} could not sync. Check your access or retry.`}
      </span>
      <ul className="w-full space-y-2">{pending.map(item => <li key={item.id}><Link className="underline focus-visible:ring-2 focus-visible:ring-blue-700" href={"/records/incidents/" + item.id}>{item.payload.location} � {new Date(item.queuedAt).toLocaleString()} � {item.id} � {item.error ? "Sync needs attention" : "Awaiting sync"}</Link></li>)}</ul>
      {online && pending.length > 0 && (
        <Button type="button" variant="outline" onClick={() => void sync()} disabled={busy} className="min-h-11">
          <RefreshCw className="mr-2 h-4 w-4" />{busy ? "Syncing." : "Retry sync"}
        </Button>
      )}
    </div>
  );
}
