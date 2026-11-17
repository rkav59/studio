"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

export type WorkspaceMember = { id: string; display_name: string; role: string; online: boolean };

export function useWorkspacePresence(userId?: string, organizationId?: string) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!userId || !organizationId) return;
    const client = getSupabase();
    const sessionId = crypto.randomUUID();
    let disposed = false;
    // Serialise heartbeat and disconnect so a late heartbeat cannot undo cleanup.
    let pending = Promise.resolve();
    const update = (online: boolean) => {
      pending = pending.then(async () => {
        const { error } = await client.rpc("workspace_heartbeat", { session_id: sessionId, connected: online });
        if (!disposed) setConnected(online && !error);
      }).catch(() => { if (!disposed) setConnected(false); });
    };
    const sync = () => update(navigator.onLine && document.visibilityState === "visible");
    sync();
    const timer = window.setInterval(sync, 30_000);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    document.addEventListener("visibilitychange", sync);
    const leave = () => update(false);
    window.addEventListener("pagehide", leave);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", leave);
      update(false);
    };
  }, [userId, organizationId]);
  const members = useQuery<WorkspaceMember[]>({
    queryKey: ["workspace-members", organizationId, userId],
    enabled: !!userId && !!organizationId,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc("workspace_members");
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 30_000,
    retry: false,
  });
  return { ...members, available: connected && !members.isError && !members.isPending };
}
