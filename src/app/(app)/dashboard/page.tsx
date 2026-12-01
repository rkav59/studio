import { Suspense } from "react";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";

export default function DashboardPage() {
  return <Suspense fallback={<div role="status">Loading dashboard...</div>}><DashboardWorkspace /></Suspense>;
}
