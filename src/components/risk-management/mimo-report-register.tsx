"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { SearchField } from "@/components/ui/search-field";
import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { listMimoIncidentReports } from "@/lib/supabase/mimo-reports";
import { mimoReportPath } from "@/lib/investigations/mimo-report";
import { displayDate } from "@/lib/supabase/investigations";

export function MimoReportRegister() {
  const { userProfile: profile }=useAuth();
  const [search,setSearch]=useRegisterValue("risk-management/mimo-report-register:search", ""),[page,setPage]=useRegisterValue("risk-management/mimo-report-register:page", 0);
  const term=useDeferredValue(search);
  const reports=useQuery({
    queryKey:["mimo-reports",profile?.id,profile?.organizationId,profile?.role,page,term],
    queryFn:()=>listMimoIncidentReports(page,term),
    enabled:!!profile&&["admin","she_officer","she_rep","authorizer"].includes(profile.role),
  });
  if(!profile||!["admin","she_officer","she_rep","authorizer"].includes(profile.role))return null;
  return <Card id="mimo-reports"><CardHeader><CardTitle role="heading" aria-level={2}>Mimo incident reports</CardTitle><p className="text-sm text-muted-foreground">Draft analyses submitted from Ask Mimo. Review these alongside your investigation evidence.</p></CardHeader><CardContent className="space-y-4">
    <SearchField aria-label="Search Mimo incident reports" placeholder="Search Mimo reports by location or title" value={search} maxLength={180} onChange={e=>{setSearch(e.target.value);setPage(0);}} />
    {reports.isPending&&<p role="status">Loading Mimo reports…</p>}
    {reports.isError&&<div role="alert">Mimo reports could not be loaded. <Button type="button" variant="outline" onClick={()=>void reports.refetch()}>Retry</Button></div>}
    {reports.data&&<><p className="text-sm text-muted-foreground" role="status">{reports.data.count} saved {reports.data.count===1?"report":"reports"}</p>
      {reports.data.rows.length?<ul className="divide-y divide-border border-y border-border">{reports.data.rows.map(report=><li key={report.id}><Link href={mimoReportPath(report.id)} className="app-card block min-w-0 space-y-1 rounded-lg bg-card p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><h3 className="font-medium break-words">{report.title}</h3><p className="text-sm text-muted-foreground">{displayDate(report.created_at)} · Draft requiring review</p></Link></li>)}</ul>:<p className="text-sm">{search?"No Mimo reports match this search.":"Reports generated in Ask Mimo will appear here."}</p>}
      {(page>0||reports.data.count>20)&&<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous reports</Button><Button type="button" variant="outline" disabled={(page+1)*20>=reports.data.count} onClick={()=>setPage(page+1)}>Next reports</Button></div>}
    </>}
  </CardContent></Card>;
}
