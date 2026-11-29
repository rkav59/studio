"use client";
import { PageHeading } from "@/components/ui/page-heading";

import { Skeleton } from "@/components/ui/skeleton";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/supabase/client";
import { collection, deleteDoc, doc, getDocs, query, setDoc, where } from "@/lib/supabase/records";
import type { KpiThreshold, KpiVisibilitySettings, KpiWorkHoursRecord, KpiStaffComplementRecord } from "@/lib/types";
import { kpiInfoMap, kpiMetricCatalog } from "@/lib/kpi-metrics";

const KPI_THRESHOLDS_COLLECTION = "kpiThresholds";
const KPI_VISIBILITY_COLLECTION = "kpiVisibilitySettings";
const KPI_WORK_HOURS_COLLECTION = "kpiWorkHours";
const KPI_STAFF_COMPLEMENT_COLLECTION = "kpiStaffComplement";
type Direction = "above" | "below";
type TargetDraft = { value: string; direction: Direction };
type CustomKpiDraft = {
  kpiKey: string;
  title: string;
  definition: string;
  metricKey: string;
  targetValue: string;
  targetDirection: Direction;
};
const emptyCustomKpi: CustomKpiDraft = {
  kpiKey: "", title: "", definition: "", metricKey: "", targetValue: "", targetDirection: "below",
};
function currentMonth() {
  const date = new Date();
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

export default function KpiSettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [targets, setTargets] = useState<Record<string, TargetDraft>>({});
  const [visibility, setVisibility] = useState<Record<string, boolean>>({});
  const [savedThresholds, setSavedThresholds] = useState<KpiThreshold[]>([]);
  const [customDraft, setCustomDraft] = useState<CustomKpiDraft>(emptyCustomKpi);
  const [isSavingCustom, setIsSavingCustom] = useState(false);
  const [workHours, setWorkHours] = useState<KpiWorkHoursRecord[]>([]);
  const [staffComplements, setStaffComplements] = useState<KpiStaffComplementRecord[]>([]);
  const [staffPeriod, setStaffPeriod] = useState(currentMonth);
  const [staffValue, setStaffValue] = useState("");
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [hoursPeriod, setHoursPeriod] = useState(currentMonth);
  const [hoursValue, setHoursValue] = useState("");
  const [isSavingHours, setIsSavingHours] = useState(false);

  const customKpis = useMemo(() => savedThresholds.filter(item => item.isCustom === true), [savedThresholds]);

  useEffect(() => {
    if (!user?.uid) {
      setIsLoading(false);
      return;
    }
    let active = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const [thresholdSnapshot, visibilitySnapshot, hoursSnapshot, staffSnapshot] = await Promise.all([
          getDocs(query(collection(db, KPI_THRESHOLDS_COLLECTION), where("userId", "==", user.uid))),
          getDocs(query(collection(db, KPI_VISIBILITY_COLLECTION), where("userId", "==", user.uid))),
          getDocs(query(collection(db, KPI_WORK_HOURS_COLLECTION), where("userId", "==", user.uid))),
          getDocs(query(collection(db, KPI_STAFF_COMPLEMENT_COLLECTION), where("userId", "==", user.uid))),
        ]);
        if (!active) return;
        const thresholds = thresholdSnapshot.docs.map(item => ({ id: item.id, ...item.data() } as KpiThreshold));
        const hours = hoursSnapshot.docs.map(item => ({ id: item.id, ...item.data() } as KpiWorkHoursRecord));
        const staff = staffSnapshot.docs.map(item => ({ id: item.id, ...item.data() } as KpiStaffComplementRecord));
        const visibilityRecord = visibilitySnapshot.docs[0]?.data() as Omit<KpiVisibilitySettings, "id"> | undefined;
        setSavedThresholds(thresholds);
        setWorkHours(hours);
        setStaffComplements(staff);
        setTargets(Object.fromEntries(Object.entries(kpiInfoMap).map(([key, info]) => {
          const existing = thresholds.find(item => item.kpiKey === key && item.isCustom !== true);
          return [key, { value: existing ? String(existing.value) : "", direction: existing?.targetDirection ?? info.defaultTargetDirection }];
        })));
        setVisibility(visibilityRecord?.visibility ?? {});
      } catch (error) {
        console.error("Error loading KPI settings:", error);
        toast({ title: "Could not load KPI settings", description: "Check your connection and try again.", variant: "destructive" });
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [user?.uid, toast]);

  const refreshDashboard = () => {
    if (user?.uid) void queryClient.invalidateQueries({ queryKey: ["vision-dashboard", user.uid] });
  };

  const saveSettings = async () => {
    if (!user?.uid || isSaving) return;
    setIsSaving(true);
    try {
      const writes: Promise<unknown>[] = [];
      for (const [key, draft] of Object.entries(targets)) {
        const stored = savedThresholds.find(item => item.kpiKey === key && item.isCustom !== true);
        if (!draft.value.trim()) {
          if (stored) writes.push(deleteDoc(doc(db, KPI_THRESHOLDS_COLLECTION, stored.id)));
          continue;
        }
        const value = Number(draft.value);
        if (!Number.isFinite(value)) throw new Error("Enter a valid target for " + (kpiInfoMap[key]?.title ?? key) + ".");
        writes.push(setDoc(doc(db, KPI_THRESHOLDS_COLLECTION, user.uid + "_" + key), {
          userId: user.uid, kpiKey: key, value, targetDirection: draft.direction, lastUpdated: new Date().toISOString(),
        }, { merge: true }));
      }
      const visibilityRecord: Omit<KpiVisibilitySettings, "id"> = {
        userId: user.uid,
        visibility: Object.fromEntries(Object.keys(kpiInfoMap).map(key => [key, visibility[key] !== false])),
        lastUpdated: new Date().toISOString(),
      };
      writes.push(setDoc(doc(db, KPI_VISIBILITY_COLLECTION, user.uid), visibilityRecord, { merge: true }));
      await Promise.all(writes);
      const next = Object.entries(targets).flatMap(([key, draft]) => {
        if (!draft.value.trim()) return [];
        const existing = savedThresholds.find(item => item.kpiKey === key && item.isCustom !== true);
        return [{ ...(existing ?? {}), id: user.uid + "_" + key, userId: user.uid, kpiKey: key, value: Number(draft.value), targetDirection: draft.direction, lastUpdated: new Date().toISOString() } as KpiThreshold];
      });
      setSavedThresholds(previous => [...previous.filter(item => item.isCustom === true), ...next]);
      refreshDashboard();
      toast({ title: "KPI settings saved" });
    } catch (error) {
      console.error("Error saving KPI settings:", error);
      toast({ title: "Could not save KPI settings", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const saveWorkHours = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.uid || isSavingHours) return;
    const hours = Number(hoursValue);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(hoursPeriod) || !hoursValue.trim() || !Number.isFinite(hours) || hours <= 0) {
      toast({ title: "Enter valid work-hour data", description: "Choose a month and enter a total greater than zero.", variant: "destructive" });
      return;
    }
    setIsSavingHours(true);
    try {
      const id = user.uid + "_" + hoursPeriod;
      const record: Omit<KpiWorkHoursRecord, "id"> = { userId: user.uid, period: hoursPeriod, hoursWorked: hours, lastUpdated: new Date().toISOString() };
      await setDoc(doc(db, KPI_WORK_HOURS_COLLECTION, id), record, { merge: true });
      const saved: KpiWorkHoursRecord = { id, ...record };
      setWorkHours(previous => previous.some(item => item.period === hoursPeriod)
        ? previous.map(item => item.period === hoursPeriod ? saved : item)
        : [...previous, saved]);
      setHoursValue("");
      refreshDashboard();
      toast({ title: "Work hours saved", description: "Rates using this month will recalculate from the saved total." });
    } catch (error) {
      console.error("Error saving work hours:", error);
      toast({ title: "Could not save work hours", description: "Try again when connected.", variant: "destructive" });
    } finally {
      setIsSavingHours(false);
    }
  };

  const editWorkHours = (record: KpiWorkHoursRecord) => {
    setHoursPeriod(record.period);
    setHoursValue(String(record.hoursWorked));
  };

  const saveStaffComplement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.uid || isSavingStaff) return;
    const count = Number(staffValue);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(staffPeriod) || !staffValue.trim() || !Number.isInteger(count) || count < 1) {
      toast({ title: "Enter valid staff complement", description: "Choose a month and enter a whole number greater than zero.", variant: "destructive" });
      return;
    }
    setIsSavingStaff(true);
    try {
      const id = user.uid + "_" + staffPeriod;
      const record: Omit<KpiStaffComplementRecord, "id"> = {
        userId: user.uid, period: staffPeriod, staffComplement: count, lastUpdated: new Date().toISOString(),
      };
      await setDoc(doc(db, KPI_STAFF_COMPLEMENT_COLLECTION, id), record, { merge: true });
      const saved: KpiStaffComplementRecord = { id, ...record };
      setStaffComplements(previous => previous.some(item => item.period === staffPeriod)
        ? previous.map(item => item.period === staffPeriod ? saved : item)
        : [...previous, saved]);
      setStaffValue("");
      refreshDashboard();
      toast({ title: "Staff complement saved", description: "Employee-based rates will use this month's recorded total." });
    } catch (error) {
      console.error("Error saving staff complement:", error);
      toast({ title: "Could not save staff complement", description: "Try again when connected.", variant: "destructive" });
    } finally {
      setIsSavingStaff(false);
    }
  };

  const editStaffComplement = (record: KpiStaffComplementRecord) => {
    setStaffPeriod(record.period);
    setStaffValue(String(record.staffComplement));
  };


  const saveCustomKpi = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.uid || isSavingCustom) return;
    const title = customDraft.title.trim();
    const metric = kpiMetricCatalog[customDraft.metricKey];
    const target = Number(customDraft.targetValue);
    if (!title || !metric || !customDraft.targetValue.trim() || !Number.isFinite(target)) {
      toast({ title: "Complete the KPI details", description: "Choose a measurable source and enter a target.", variant: "destructive" });
      return;
    }
    setIsSavingCustom(true);
    try {
      const existing = customKpis.find(item => item.kpiKey === customDraft.kpiKey);
      const kpiKey = customDraft.kpiKey || "Custom_" + crypto.randomUUID().replace(/-/g, "");
      const id = user.uid + "_" + kpiKey;
      const record: Omit<KpiThreshold, "id"> = {
        userId: user.uid, kpiKey, title, definition: customDraft.definition.trim(),
        metricKey: customDraft.metricKey, value: target, targetDirection: customDraft.targetDirection,
        isCustom: true, isVisible: existing?.isVisible !== false, lastUpdated: new Date().toISOString(),
      };
      await setDoc(doc(db, KPI_THRESHOLDS_COLLECTION, id), record, { merge: true });
      const saved: KpiThreshold = { id, ...record };
      setSavedThresholds(previous => previous.some(item => item.kpiKey === kpiKey)
        ? previous.map(item => item.kpiKey === kpiKey ? saved : item)
        : [...previous, saved]);
      setCustomDraft(emptyCustomKpi);
      refreshDashboard();
      toast({ title: "Custom KPI saved", description: "Its value is calculated from saved SHEiQpro records." });
    } catch (error) {
      console.error("Error saving custom KPI:", error);
      toast({ title: "Could not save custom KPI", description: "Try again.", variant: "destructive" });
    } finally {
      setIsSavingCustom(false);
    }
  };

  const editCustomKpi = (item: KpiThreshold) => setCustomDraft({
    kpiKey: item.kpiKey, title: item.title ?? "", definition: item.definition ?? "",
    metricKey: item.metricKey ?? "", targetValue: String(item.value), targetDirection: item.targetDirection,
  });

  const toggleCustomKpiVisibility = async (item: KpiThreshold, isVisible: boolean) => {
    if (!user?.uid) return;
    const updated = { ...item, isVisible, lastUpdated: new Date().toISOString() };
    const { id, ...record } = updated;
    try {
      await setDoc(doc(db, KPI_THRESHOLDS_COLLECTION, id), record, { merge: true });
      setSavedThresholds(previous => previous.map(kpi => kpi.kpiKey === item.kpiKey ? updated : kpi));
      refreshDashboard();
    } catch (error) {
      console.error("Error updating custom KPI visibility:", error);
      toast({ title: "Could not update dashboard visibility", variant: "destructive" });
    }
  };

  const removeCustomKpi = async (item: KpiThreshold) => {
    if (!user?.uid || !window.confirm("Delete this custom KPI? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, KPI_THRESHOLDS_COLLECTION, item.id));
      setSavedThresholds(previous => previous.filter(kpi => kpi.kpiKey !== item.kpiKey));
      if (customDraft.kpiKey === item.kpiKey) setCustomDraft(emptyCustomKpi);
      refreshDashboard();
      toast({ title: "Custom KPI deleted" });
    } catch (error) {
      console.error("Error deleting custom KPI:", error);
      toast({ title: "Could not delete custom KPI", variant: "destructive" });
    }
  };

  const updateTarget = (key: string, field: keyof TargetDraft, value: string) => {
    setTargets(previous => ({ ...previous, [key]: { ...previous[key], [field]: value } }));
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading className="">KPI Settings & Measurements</PageHeading>
        <Button type="button" variant="outline" onClick={() => router.push("/dashboard")}><ArrowLeft className="mr-2 h-4 w-4" />Back to Dashboard</Button>
      </div>

      {isLoading ? <div className="p-8 text-center text-muted-foreground">Loading KPI data…</div> : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Monthly staff complement</CardTitle>
              <CardDescription>Record the total employees covered by incident records in your account for each month. Employee-based KPIs use the average monthly total and remain unavailable until each month in the selected dashboard period has a staff count.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={saveStaffComplement} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className="block space-y-1.5 text-sm font-medium">Reporting month
                  <Input type="month" required value={staffPeriod} onChange={event => setStaffPeriod(event.target.value)} />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">Staff complement
                  <Input type="number" min="1" step="1" required value={staffValue} onChange={event => setStaffValue(event.target.value)} placeholder="e.g. 250" />
                </label>
                <Button type="submit" disabled={isSavingStaff} loading={isSavingStaff}>{isSavingStaff ? "Saving…" : "Save staff count"}</Button>
              </form>
              {staffComplements.length === 0 ? <p className="text-sm text-muted-foreground">Add monthly staff totals to make employee-based rates available.</p> : (
                <div className="divide-y rounded-md border">
                  {[...staffComplements].sort((a, b) => b.period.localeCompare(a.period)).slice(0, 12).map(record => (
                    <div key={record.period} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <span><strong>{record.period}</strong> · {record.staffComplement.toLocaleString()} employees</span>
                      <Button type="button" variant="outline" size="sm" onClick={() => editStaffComplement(record)}>Edit</Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Monthly hours worked</CardTitle>
              <CardDescription>Record the total hours worked for the same sites and workforce covered by incident records in your account. TRIR, near-miss frequency rate and injury severity rate use these measured hours as their denominator.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={saveWorkHours} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className="block space-y-1.5 text-sm font-medium">Reporting month
                  <Input type="month" required value={hoursPeriod} onChange={event => setHoursPeriod(event.target.value)} />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">Total work hours
                  <Input type="number" min="0.01" step="any" required value={hoursValue} onChange={event => setHoursValue(event.target.value)} placeholder="e.g. 24,500" />
                </label>
                <Button type="submit" disabled={isSavingHours} loading={isSavingHours}>{isSavingHours ? "Saving…" : "Save hours"}</Button>
              </form>
              {workHours.length === 0 ? <p className="text-sm text-muted-foreground">Add monthly totals to make hours-based rates available.</p> : (
                <div className="divide-y rounded-md border">
                  {[...workHours].sort((a, b) => b.period.localeCompare(a.period)).slice(0, 12).map(record => (
                    <div key={record.period} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <span><strong>{record.period}</strong> · {record.hoursWorked.toLocaleString()} hours</span>
                      <Button type="button" variant="outline" size="sm" onClick={() => editWorkHours(record)}>Edit</Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Create a custom KPI from measured data</CardTitle>
              <CardDescription>Choose a calculation that SHEiQpro can derive from saved records. Current values update when those records or hours are changed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={saveCustomKpi} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="block space-y-1.5 text-sm font-medium">KPI name
                    <Input required maxLength={80} value={customDraft.title} onChange={event => setCustomDraft(draft => ({ ...draft, title: event.target.value }))} placeholder="e.g. Site near-miss rate" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Measured from
                    <select required value={customDraft.metricKey} onChange={event => {
                      const metricKey = event.target.value;
                      setCustomDraft(draft => ({ ...draft, metricKey, targetDirection: kpiMetricCatalog[metricKey]?.defaultTargetDirection ?? draft.targetDirection }));
                    }} className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                      <option value="">Select a measured KPI</option>
                      {Object.entries(kpiMetricCatalog).map(([key, metric]) => <option key={key} value={key}>{metric.label}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Target value
                    <Input required type="number" step="any" value={customDraft.targetValue} onChange={event => setCustomDraft(draft => ({ ...draft, targetValue: event.target.value }))} placeholder="Enter target" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Target direction
                    <select value={customDraft.targetDirection} onChange={event => setCustomDraft(draft => ({ ...draft, targetDirection: event.target.value as Direction }))} className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                      <option value="below">Lower is better</option><option value="above">Higher is better</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium md:col-span-2">Definition (optional)
                    <Input maxLength={240} value={customDraft.definition} onChange={event => setCustomDraft(draft => ({ ...draft, definition: event.target.value }))} placeholder="Describe what the KPI helps you monitor" />
                  </label>
                </div>
                {customDraft.metricKey && <p className="text-sm text-muted-foreground">{kpiMetricCatalog[customDraft.metricKey]?.description} Unit: {kpiMetricCatalog[customDraft.metricKey]?.unit}.</p>}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={isSavingCustom} loading={isSavingCustom}>{isSavingCustom ? "Saving…" : <><Plus className="mr-2 h-4 w-4" />{customDraft.kpiKey ? "Update KPI" : "Add KPI"}</>}</Button>
                  {customDraft.kpiKey && <Button type="button" variant="outline" onClick={() => setCustomDraft(emptyCustomKpi)}>Cancel editing</Button>}
                </div>
              </form>

              {customKpis.length === 0 ? <p className="text-sm text-muted-foreground">No custom KPIs yet.</p> : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {customKpis.map(item => {
                    const metric = item.metricKey ? kpiMetricCatalog[item.metricKey] : undefined;
                    return <div key={item.kpiKey} className="space-y-3 rounded-lg border p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold">{item.title || item.kpiKey}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">{metric?.label ?? "Metric unavailable"} · target {item.value}{metric?.unit ? " " + metric.unit : ""} · {item.targetDirection === "above" ? "higher" : "lower"} is better</p>
                          {item.definition && <p className="mt-1 text-sm text-muted-foreground">{item.definition}</p>}
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox checked={item.isVisible !== false} onCheckedChange={checked => void toggleCustomKpiVisibility(item, checked === true)} />Show on dashboard
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => editCustomKpi(item)}><Pencil className="mr-2 h-4 w-4" />Edit</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => void removeCustomKpi(item)}><Trash2 className="mr-2 h-4 w-4" />Delete</Button>
                      </div>
                    </div>;
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Built-in dashboard KPI targets and visibility</CardTitle>
              <CardDescription>These indicators use calculations from saved incident, audit and training records. A blank target removes the target from the dashboard.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {Object.entries(kpiInfoMap).map(([key, info]) => (
                  <div key={key} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{info.title}</p>
                      <label className="mt-2 block text-xs text-muted-foreground">Target ({info.unit === "%" ? "percent" : "value"})
                        <Input type="number" step="any" value={targets[key]?.value ?? ""} onChange={event => updateTarget(key, "value", event.target.value)} />
                      </label>
                      <label className="mt-2 block text-xs text-muted-foreground">Target direction
                        <select value={targets[key]?.direction ?? info.defaultTargetDirection} onChange={event => updateTarget(key, "direction", event.target.value)} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                          <option value="below">Lower is better</option><option value="above">Higher is better</option>
                        </select>
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox checked={visibility[key] !== false} onCheckedChange={checked => setVisibility(previous => ({ ...previous, [key]: checked === true }))} />Visible
                    </label>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <Button type="button" onClick={() => void saveSettings()} disabled={isSaving}>{isSaving ? <><Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />Saving…</> : <><Save className="mr-2 h-4 w-4" />Save KPI settings</>}</Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}

