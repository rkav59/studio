"use client";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";


import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IncidentForm, type IncidentFormValues } from "@/components/risk-management/incident-form";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import Link from "next/link";
import { onOutboxChanged, pendingIncidents, queueIncident, syncPendingIncidents } from "@/lib/offline/incident-outbox";
import type { Incident } from "@/lib/types";
import { ArrowLeft, Megaphone } from "lucide-react";

export default function NewIncidentPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionId = useRef<string | null>(null);
  const [receipt,setReceipt]=useState<{id:string;location:string;description:string;time:string;pending:boolean}|null>(null);
  useEffect(() => onOutboxChanged(() => { if(receipt && user && userProfile) void pendingIncidents(user.uid,userProfile.organizationId).then(items=>setReceipt(current=>current?{...current,pending:items.some(item=>item.id===current.id)}:null)); }),[receipt?.id,user?.uid,userProfile?.organizationId]);

  const handleSaveIncident = async (data: IncidentFormValues) => {
    if (isSubmitting) return false;
    if (!user?.uid || !userProfile?.organizationId) {
      toast({ title: "Sign in required", description: "Your organisation membership must be available before saving a report.", variant: "destructive" });
      return false;
    }
    if (!["admin", "she_officer", "she_rep"].includes(userProfile.role)) {
      toast({ title: "Access denied", description: "Your role cannot create incident reports.", variant: "destructive" });
      return false;
    }
    setIsSubmitting(true);
    const id = submissionId.current ??= crypto.randomUUID();
    const payload: Omit<Incident, "id"> = {
      userId: user.uid,
      organizationId: userProfile.organizationId,
      type: data.type,
      description: data.description,
      location: data.location,
      timestamp: data.timestamp.toISOString(),
      region: data.region,
      reportedBy: data.reportedBy,
      classificationStatus: "Awaiting classification",
      spillResponse: data.isEnvironmentalSpill ? data.spillResponse : undefined,
      isRecordable: undefined,
      lostWorkDays: undefined,
      isFatality: undefined,
      severityLevel: data.severityLevel,
      rootCauseAnalyzed: undefined,
      status: data.status,
    };
    try {
      // Save first so a connection loss during the request cannot discard the report.
      await queueIncident({
        id,
        userId: user.uid,
        organizationId: userProfile.organizationId,
        payload,
        queuedAt: new Date().toISOString(),
      });
      let stillPending = true;
      try {
        if (navigator.onLine) await syncPendingIncidents(user.uid, userProfile.organizationId);
        stillPending = (await pendingIncidents(user.uid, userProfile.organizationId)).some(item => item.id === id);
      } catch {
        // The outbox write succeeded. Treat an interrupted sync check as pending.
      }
      toast(stillPending
        ? { title: "Saved on this device", description: "This report has not reached the server. It will retry when you reconnect; keep this browser's data until it syncs." }
        : { title: "Report logged", description: "The report has synced successfully." });
      if(stillPending) setReceipt({id,location:data.location,description:data.description,time:new Date().toISOString(),pending:true});
      else router.push("/records/incidents/" + encodeURIComponent(id));
      return true;
    } catch (error) {
      toast({ title: "Could not save report", description: (error as Error).message, variant: "destructive" });
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => router.push("/risk-management");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <BackButton onClick={handleCancel} label="Back to Risk Management" />
        <PageHeading className="flex items-center gap-2">
          Log New Incident / Event
        </PageHeading>
      </div>
      {receipt ? <section className="app-card space-y-4 rounded-xl bg-card p-5 [overflow-wrap:anywhere]"><h2 className="text-xl font-semibold">{receipt.pending?"Saved on this device":"Synced report"}</h2><p>Report ID: {receipt.id}</p><p>{receipt.location} · {new Date(receipt.time).toLocaleString()}</p><p>{receipt.description}</p><p role="status">{receipt.pending?"Awaiting server sync. Keep this browser’s data until upload is confirmed.":"Saved on the server."}</p><div className="flex flex-wrap gap-2">{!receipt.pending && <Button asChild><Link href={"/records/incidents/"+receipt.id}>View report</Link></Button>}<Button variant="outline" onClick={()=>{submissionId.current=null;setReceipt(null);}}>Log another report</Button></div></section> : <IncidentForm recoverDraft onSave={handleSaveIncident} onCancel={handleCancel} isSubmitting={isSubmitting} />}
    </div>
  );
}
