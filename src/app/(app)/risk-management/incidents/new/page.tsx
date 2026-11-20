"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IncidentForm, type IncidentFormValues } from "@/components/risk-management/incident-form";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { pendingIncidents, queueIncident, syncPendingIncidents } from "@/lib/offline/incident-outbox";
import type { Incident } from "@/lib/types";
import { ArrowLeft, Megaphone } from "lucide-react";

export default function NewIncidentPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user, userProfile } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSaveIncident = async (data: IncidentFormValues) => {
    if (isSubmitting) return;
    if (!user?.uid || !userProfile?.organizationId) {
      toast({ title: "Sign in required", description: "Your organisation membership must be available before saving a report.", variant: "destructive" });
      return;
    }
    if (!["admin", "she_officer", "she_rep"].includes(userProfile.role)) {
      toast({ title: "Access denied", description: "Your role cannot create incident reports.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    const id = crypto.randomUUID();
    const payload: Omit<Incident, "id"> = {
      userId: user.uid,
      organizationId: userProfile.organizationId,
      type: data.type,
      description: data.description,
      location: data.location,
      timestamp: data.timestamp.toISOString(),
      region: data.region,
      reportedBy: data.reportedBy,
      classification: data.classification,
      spillResponse: data.isEnvironmentalSpill ? data.spillResponse : undefined,
      isRecordable: data.isRecordable,
      lostWorkDays: data.lostWorkDays,
      isFatality: data.isFatality,
      severityLevel: data.severityLevel,
      rootCauseAnalyzed: data.rootCauseAnalyzed,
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
      if (navigator.onLine) await syncPendingIncidents(user.uid, userProfile.organizationId);
      const stillPending = (await pendingIncidents(user.uid, userProfile.organizationId)).some(item => item.id === id);
      toast(stillPending
        ? { title: "Saved on this device", description: "This report has not reached the server. It will retry when you reconnect; keep this browser's data until it syncs." }
        : { title: "Report logged", description: "The report has synced successfully." });
      router.push("/risk-management");
    } catch (error) {
      toast({ title: "Could not save report", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => router.push("/risk-management");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="outline" size="icon" onClick={handleCancel} aria-label="Back to Risk Management">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Megaphone className="h-6 w-6 text-orange-500" /> Log New Incident / Event
        </h1>
      </div>
      <IncidentForm onSave={handleSaveIncident} onCancel={handleCancel} isSubmitting={isSubmitting} />
    </div>
  );
}
