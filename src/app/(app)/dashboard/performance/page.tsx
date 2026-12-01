import { Suspense } from "react";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";

export default function PerformancePage() {
  return <Suspense fallback={<div role="status">Loading performance indicators...</div>}><DashboardWorkspace performance /></Suspense>;
}
