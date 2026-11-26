"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
export default function WorkspaceHomePage() {
  const { preferences, isLoading, error, needsWorkspaceSetup } = useWorkspacePreferences();
  const router = useRouter();
  useEffect(() => { if (!isLoading) router.replace(error ? "/dashboard" : needsWorkspaceSetup ? "/settings#workspace" : preferences.landingPage); }, [preferences.landingPage, isLoading, error, needsWorkspaceSetup, router]);
  return <p role="status">Opening your workspace...</p>;
}
