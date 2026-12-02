"use client";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { BackButton } from "@/components/ui/back-button";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
import { getMimoIncidentReport } from "@/lib/supabase/mimo-reports";
import { MimoIncidentReportPreview, MimoReportDownloads } from "@/components/risk-management/mimo-incident-report";
export default function MimoIncidentReportPage() {
  const { id }=useParams<{id:string}>();
  const { userProfile:profile }=useAuth();
  const valid=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
  const allowed=!!profile&&["admin","she_officer","she_rep","authorizer"].includes(profile.role);
  const report=useQuery({
    queryKey:["mimo-report",profile?.id,profile?.organizationId,profile?.role,id],
    queryFn:()=>getMimoIncidentReport(id),enabled:allowed&&valid,retry:false,
  });
  return <div className="min-w-0 space-y-6"><BackButton href="/risk-management/investigations?view=mimo" label="Back to investigations"/><PageHeading>Mimo incident report</PageHeading>
    {!profile?<p role="status">Loading your workspace…</p>:!allowed?<p>Incident reports are restricted to authorised team members.</p>:!valid?<p role="alert">This report reference is invalid.</p>:report.isPending?<p role="status">Loading saved report…</p>:report.isError?<div role="alert">The report could not be loaded. <Button variant="outline" onClick={()=>void report.refetch()}>Retry</Button></div>:!report.data?<p role="alert">This report is unavailable or you do not have access.</p>:<><MimoReportDownloads report={report.data}/><MimoIncidentReportPreview report={report.data}/></>}
  </div>;
}
