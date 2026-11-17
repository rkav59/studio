"use client";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where } from "@/lib/supabase/records";
import type { SheMeeting, SheProgram } from "@/lib/types";

export function useWorkspaceAgenda(enabled = true) {
  const { user, userProfile } = useAuth();
  const organizationId = userProfile?.organizationId;
  return useQuery({
    queryKey: ["workspace-agenda", organizationId, user?.uid],
    enabled: enabled && !!organizationId && !!user, refetchInterval: 60_000, staleTime: 30_000,
    queryFn: async () => {
      const read = async <T,>(name: string) => {
        const result = await getDocs(query(collection(db, name), where("organizationId", "==", organizationId)));
        return result.docs.map(d => ({ ...d.data(), id: d.id }) as T);
      };
      const [programs, meetings] = await Promise.all([read<SheProgram>("shePrograms"), read<SheMeeting>("sheMeetings")]);
      return { programs, meetings };
    },
  });
}
