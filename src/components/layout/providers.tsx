
"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/contexts/auth-context";
import { WorkspacePreferencesProvider } from "@/contexts/workspace-preferences-context";
import { Toaster } from "@/components/ui/toaster";
import { VisionThemeProvider } from "@/components/dashboard/vision-theme";
import { RECORD_MUTATION_EVENT } from "@/lib/supabase/records";
import React, { useEffect, useState } from "react";

function DashboardDataSync() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const dashboardCollections = new Set([
      "incidents", "sheqAudits", "trainingRecords", "sheMeetings", "shePrograms",
      "kpiThresholds", "kpiVisibilitySettings", "kpiWorkHours", "kpiStaffComplement",
    ]);
    const onRecordMutation = (event: Event) => {
      const collectionName = (event as CustomEvent<{ collectionName?: string }>).detail?.collectionName;
      if (collectionName && dashboardCollections.has(collectionName)) {
        void queryClient.invalidateQueries({ queryKey: ["vision-dashboard"] });
      }
    };
    window.addEventListener(RECORD_MUTATION_EVENT, onRecordMutation);
    return () => window.removeEventListener(RECORD_MUTATION_EVENT, onRecordMutation);
  }, [queryClient]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  // useState ensures QueryClient is only created once per client session,
  // preventing re-creation on every render, which is good for performance and stability.
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        refetchInterval: 60_000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: 2,
        retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 30_000),
      },
    },
  }));

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <VisionThemeProvider>
      <QueryClientProvider client={queryClient}>
        <DashboardDataSync />
        <AuthProvider>
          <WorkspacePreferencesProvider>{children}</WorkspacePreferencesProvider>
        </AuthProvider>
        <Toaster />
      </QueryClientProvider>
      </VisionThemeProvider>
    </ThemeProvider>
  );
}
