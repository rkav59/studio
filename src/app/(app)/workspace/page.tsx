"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
export default function WorkspaceHomePage() {
  const { preferences, isLoading, error } = useWorkspacePreferences();
  const router = useRouter();
  useEffect(() => { if (!isLoading) router.replace(error ? "/dashboard" : preferences.landingPage); }, [preferences.landingPage, isLoading, error, router]);
  return <p role="status">Opening your workspace...</p>;
}
