"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { workspaceHomeDestination } from "@/lib/workspace-setup";
export default function WorkspaceHomePage() {
  const { preferences, isLoading, error, needsWorkspaceSetup } = useWorkspacePreferences();
  const router = useRouter();
  useEffect(() => { const destination = workspaceHomeDestination({ isLoading, hasError: !!error, needsSetup: needsWorkspaceSetup, landingPage: preferences.landingPage }); if (destination) router.replace(destination); }, [preferences.landingPage, isLoading, error, needsWorkspaceSetup, router]);
  return <p role="status">Opening your workspace...</p>;
}
