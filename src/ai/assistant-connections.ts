"use client";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

export type AssistantConnection = { client: { id: string; name: string }; scopes: string[] };
export async function loadAssistantConnections(): Promise<AssistantConnection[]> {
  const client = getSupabase();
  const { data: { session } } = await client.auth.getSession();
  if (!session) throw new Error("Sign in to check your AI connections.");
  const { data, error } = await client.auth.oauth.listGrants();
  if (error) throw new Error("Your AI connections could not be checked. Retry before connecting again.");
  return data ?? [];
}

/** Recheck on return from an assistant and on account changes; never persist grants. */
export function useAssistantConnections() {
  const [connections, setConnections] = useState<AssistantConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    setLoading(true);
    try { const grants = await loadAssistantConnections(); setConnections(grants); setError(""); }
    catch (e) { setConnections([]); setError(e instanceof Error ? e.message : "Could not check connections."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void reload();
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    const { data: { subscription } } = getSupabase().auth.onAuthStateChange(() => {
      // Run outside Supabase's auth callback lock.
      setConnections([]); setTimeout(() => void reload(), 0);
    });
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => { subscription.unsubscribe(); window.removeEventListener("focus", onVisible); document.removeEventListener("visibilitychange", onVisible); };
  }, [reload]);
  return { connections, loading, error, reload };
}
