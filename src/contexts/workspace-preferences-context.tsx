"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { defaultPreferences, preferenceSchema, type WorkspacePreferences } from "@/lib/workspace-preferences";

type PreferencesContext = {
  preferences: WorkspacePreferences; isLoading: boolean; error: Error | null;
  save: (value: WorkspacePreferences) => Promise<void>; isSaving: boolean; reload: () => void; needsWorkspaceSetup: boolean;
};
const Context = createContext<PreferencesContext | null>(null);
export function WorkspacePreferencesProvider({ children }: { children: ReactNode }) {
  const { user, userProfile, isLoadingProfile } = useAuth();
  const client = useQueryClient();
  const organizationId = userProfile?.organizationId;
  const key = ["workspace-preferences", user?.uid, organizationId];
  const query = useQuery({
    queryKey: key, enabled: !!user && !!organizationId, retry: false, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().from("user_preferences").select("preferences").eq("user_id", user!.uid).eq("organization_id", organizationId!).maybeSingle();
      if (error) throw error;
      return { preferences: preferenceSchema.parse(data?.preferences ?? {}), exists: !!data };
    },
  });
  const mutation = useMutation({
    mutationFn: async (value: WorkspacePreferences) => {
      if (!user || !organizationId) throw new Error("Sign in to save your settings.");
      const preferences = preferenceSchema.parse(value);
      const { error } = await getSupabase().from("user_preferences").upsert({ user_id: user.uid, organization_id: organizationId, preferences }, { onConflict: "user_id,organization_id" });
      if (error) throw error;
      client.setQueryData(key, { preferences, exists: true });
    },
  });
  const preferences = query.data?.preferences ?? defaultPreferences;
  useEffect(() => {
    if (!user) return;
    const root = document.documentElement;
    root.dataset.workspaceText = preferences.display.textSize;
    root.dataset.workspaceDensity = preferences.display.density;
    root.dataset.workspaceMotion = preferences.display.reducedMotion ? "reduced" : "system";
    return () => { delete root.dataset.workspaceText; delete root.dataset.workspaceDensity; delete root.dataset.workspaceMotion; };
  }, [user, preferences.display.textSize, preferences.display.density, preferences.display.reducedMotion]);
  return <Context.Provider value={{ preferences, isLoading: !!user && (isLoadingProfile || query.isLoading), error: query.error, save: mutation.mutateAsync, isSaving: mutation.isPending, reload: () => { void query.refetch(); }, needsWorkspaceSetup: query.data?.exists === false }}>{children}</Context.Provider>;
}
export function useWorkspacePreferences() {
  const value = useContext(Context);
  if (!value) throw new Error("WorkspacePreferencesProvider is required");
  return value;
}
