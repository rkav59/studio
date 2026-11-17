"use client";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import type { OrganisationBranding } from "@/lib/workspace-preferences";

export function useOrganisationBranding() {
  const { user, userProfile } = useAuth();
  const organizationId = userProfile?.organizationId;
  return useQuery<OrganisationBranding>({
    queryKey: ["organisation-branding", organizationId, user?.uid],
    enabled: !!organizationId && !!user, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().from("organizations").select("id,name,tagline,logo_data_uri").eq("id", organizationId!).single();
      if (error) throw error;
      return data;
    },
  });
}
