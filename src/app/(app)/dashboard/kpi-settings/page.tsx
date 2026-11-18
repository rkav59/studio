
"use client";

import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Settings, Save, Loader2 as FormLoader, ArrowLeft, Eye, EyeOff, Plus, Pencil, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from '@/contexts/auth-context';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/supabase/client';
import { collection, doc, getDoc, setDoc, deleteDoc, query, where, getDocs, Timestamp } from '@/lib/supabase/records';
import type { KpiThreshold, KpiVisibilitySettings } from '@/lib/types';
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { kpiInfoMap } from "@/components/dashboard/overview-cards";
import { useRouter } from 'next/navigation';
import { Separator } from '@/components/ui/separator';
import { useQueryClient } from "@tanstack/react-query";

const KPI_THRESHOLDS_COLLECTION = 'kpiThresholds';
const KPI_VISIBILITY_COLLECTION = 'kpiVisibilitySettings';

const kpiThresholdItemSchema = z.object({
  kpiKey: z.string(),
  title: z.string(),
  value: z.coerce.number({invalid_type_error: "Value must be a number."}).optional(),
  targetDirection: z.enum(['above', 'below'], {errorMap: () => ({ message: "Please select target direction." })}).optional(),
});

const kpiThresholdsFormSchema = z.object({
  thresholds: z.array(kpiThresholdItemSchema),
});

type KpiThresholdsFormValues = z.infer<typeof kpiThresholdsFormSchema>;

const kpiVisibilityItemSchema = z.object({
  kpiKey: z.string(),
  title: z.string(),
  isVisible: z.boolean(),
});

const kpiVisibilityFormSchema = z.object({
  visibilities: z.array(kpiVisibilityItemSchema),
});
type KpiVisibilityFormValues = z.infer<typeof kpiVisibilityFormSchema>;

type CustomKpiDraft = {
  kpiKey: string;
  title: string;
  definition: string;
  unit: string;
  currentValue: string;
  targetValue: string;
  targetDirection: 'above' | 'below';
};
const emptyCustomKpiDraft: CustomKpiDraft = {
  kpiKey: '', title: '', definition: '', unit: '', currentValue: '', targetValue: '', targetDirection: 'below',
};

export default function KpiSettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [customKpis, setCustomKpis] = useState<KpiThreshold[]>([]);
  const [customDraft, setCustomDraft] = useState<CustomKpiDraft>(emptyCustomKpiDraft);
  const [isSavingCustom, setIsSavingCustom] = useState(false);
  
  const defaultThresholdFormValues = useMemo<KpiThresholdsFormValues>(() => ({
    thresholds: Object.keys(kpiInfoMap).map(key => ({
      kpiKey: key,
      title: kpiInfoMap[key].title || key,
      value: undefined,
      targetDirection: kpiInfoMap[key].defaultTargetDirection,
    })),
  }), []);

  const defaultVisibilityFormValues = useMemo<KpiVisibilityFormValues>(() => ({
    visibilities: Object.keys(kpiInfoMap).map(key => ({
      kpiKey: key,
      title: kpiInfoMap[key].title || key,
      isVisible: true, // Default to visible
    })),
  }), []);

  const thresholdForm = useForm<KpiThresholdsFormValues>({
    resolver: zodResolver(kpiThresholdsFormSchema),
    defaultValues: defaultThresholdFormValues,
  });

  const visibilityForm = useForm<KpiVisibilityFormValues>({
    resolver: zodResolver(kpiVisibilityFormSchema),
    defaultValues: defaultVisibilityFormValues,
  });

  const { fields: thresholdFields } = useFieldArray({
    control: thresholdForm.control,
    name: "thresholds",
  });

  const { fields: visibilityFields } = useFieldArray({
    control: visibilityForm.control,
    name: "visibilities",
  });

  useEffect(() => {
    if (!user?.uid) return;
    const fetchSettings = async () => {
      setIsLoading(true);
      try {
        // Fetch Thresholds
        const thresholdQuery = query(collection(db, KPI_THRESHOLDS_COLLECTION), where("userId", "==", user.uid));
        const thresholdSnapshot = await getDocs(thresholdQuery);
        const fetchedThresholds: KpiThreshold[] = [];
        thresholdSnapshot.forEach((docSnap) => {
          fetchedThresholds.push({ id: docSnap.id, ...docSnap.data() } as KpiThreshold);
        });
        setCustomKpis(fetchedThresholds.filter(item => item.isCustom === true));
        const updatedThresholdFormValues = defaultThresholdFormValues.thresholds.map(defaultItem => {
          const matchingFetched = fetchedThresholds.find(ft => ft.kpiKey === defaultItem.kpiKey);
          return matchingFetched 
            ? { ...defaultItem, value: matchingFetched.value, targetDirection: matchingFetched.targetDirection }
            : defaultItem;
        });
        thresholdForm.reset({ thresholds: updatedThresholdFormValues });

        // Fetch Visibility Settings
        const visibilityDocRef = doc(db, KPI_VISIBILITY_COLLECTION, user.uid);
        const visibilitySnap = await getDoc(visibilityDocRef);
        if (visibilitySnap.exists()) {
          const data = visibilitySnap.data() as Omit<KpiVisibilitySettings, 'id'>;
          const updatedVisibilityFormValues = defaultVisibilityFormValues.visibilities.map(defaultItem => ({
            ...defaultItem,
            isVisible: data.visibility[defaultItem.kpiKey] !== undefined ? data.visibility[defaultItem.kpiKey] : true,
          }));
          visibilityForm.reset({ visibilities: updatedVisibilityFormValues });
        } else {
          // If no settings found, all KPIs are visible by default (already set in defaultVisibilityFormValues)
          visibilityForm.reset(defaultVisibilityFormValues);
        }

      } catch (error) {
        console.error("Error fetching KPI settings:", error);
        toast({ title: "Error", description: "Could not load KPI settings.", variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };
    fetchSettings();
  }, [user?.uid, thresholdForm, visibilityForm, toast, defaultThresholdFormValues.thresholds, defaultVisibilityFormValues.visibilities]);


  const saveCustomKpi = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.uid || isSavingCustom) return;
    const title = customDraft.title.trim();
    const unit = customDraft.unit.trim();
    const currentValue = Number(customDraft.currentValue);
    const targetValue = Number(customDraft.targetValue);
    if (!title || customDraft.currentValue.trim() === '' || customDraft.targetValue.trim() === '' ||
      !Number.isFinite(currentValue) || !Number.isFinite(targetValue)) {
      toast({ title: "Check the KPI details", description: "Enter a name, current value and target before saving.", variant: "destructive" });
      return;
    }
    setIsSavingCustom(true);
    try {
      const existing = customKpis.find(item => item.kpiKey === customDraft.kpiKey);
      const kpiKey = customDraft.kpiKey || "Custom_" + crypto.randomUUID().replace(/-/g, "");
      const id = user.uid + "_" + kpiKey;
      const record: Omit<KpiThreshold, "id"> = {
        userId: user.uid,
        kpiKey,
        title,
        definition: customDraft.definition.trim(),
        unit,
        currentValue,
        value: targetValue,
        targetDirection: customDraft.targetDirection,
        isCustom: true,
        isVisible: existing?.isVisible !== false,
        lastUpdated: new Date().toISOString(),
      };
      await setDoc(doc(db, KPI_THRESHOLDS_COLLECTION, id), record, { merge: true });
      const saved: KpiThreshold = { id, ...record };
      setCustomKpis(previous => previous.some(item => item.kpiKey === kpiKey)
        ? previous.map(item => item.kpiKey === kpiKey ? saved : item)
        : [...previous, saved]);
      setCustomDraft(emptyCustomKpiDraft);
      void queryClient.invalidateQueries({ queryKey: ["vision-dashboard", user.uid] });
      toast({ title: "Custom KPI saved", description: "It is now available in your dashboard performance table." });
    } catch (error) {
      console.error("Error saving custom KPI:", error);
      toast({ title: "Error", description: "Could not save this custom KPI.", variant: "destructive" });
    } finally {
      setIsSavingCustom(false);
    }
  };

  const editCustomKpi = (item: KpiThreshold) => setCustomDraft({
    kpiKey: item.kpiKey,
    title: item.title ?? "",
    definition: item.definition ?? "",
    unit: item.unit ?? "",
    currentValue: item.currentValue === undefined ? "" : String(item.currentValue),
    targetValue: String(item.value),
    targetDirection: item.targetDirection,
  });

  const toggleCustomKpiVisibility = async (item: KpiThreshold, isVisible: boolean) => {
    if (!user?.uid) return;
    const updated = { ...item, isVisible, lastUpdated: new Date().toISOString() };
    const { id, ...record } = updated;
    try {
      await setDoc(doc(db, KPI_THRESHOLDS_COLLECTION, id), record, { merge: true });
      setCustomKpis(previous => previous.map(kpi => kpi.kpiKey === item.kpiKey ? updated : kpi));
      void queryClient.invalidateQueries({ queryKey: ["vision-dashboard", user.uid] });
    } catch (error) {
      console.error("Error updating custom KPI visibility:", error);
      toast({ title: "Error", description: "Could not update dashboard visibility.", variant: "destructive" });
    }
  };

  const removeCustomKpi = async (item: KpiThreshold) => {
    if (!user?.uid || !window.confirm("Delete this custom KPI? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, KPI_THRESHOLDS_COLLECTION, item.id));
      setCustomKpis(previous => previous.filter(kpi => kpi.kpiKey !== item.kpiKey));
      void queryClient.invalidateQueries({ queryKey: ["vision-dashboard", user.uid] });
      if (customDraft.kpiKey === item.kpiKey) setCustomDraft(emptyCustomKpiDraft);
      toast({ title: "Custom KPI deleted" });
    } catch (error) {
      console.error("Error deleting custom KPI:", error);
      toast({ title: "Error", description: "Could not delete this custom KPI.", variant: "destructive" });
    }
  };

  const onSaveSettings = async () => {
    if (!user?.uid) return;
    setIsSaving(true);
    try {
      // Save Thresholds
      const thresholdData = thresholdForm.getValues();
      const thresholdPromises = thresholdData.thresholds
        .filter(item => item.value !== undefined && item.targetDirection !== undefined)
        .map(async (item) => {
          const thresholdDocRef = doc(db, KPI_THRESHOLDS_COLLECTION, `${user.uid}_${item.kpiKey}`);
          const thresholdItemData: Omit<KpiThreshold, 'id'> = {
            userId: user.uid,
            kpiKey: item.kpiKey,
            value: item.value!,
            targetDirection: item.targetDirection!,
            lastUpdated: new Date().toISOString(),
          };
          await setDoc(thresholdDocRef, thresholdItemData, { merge: true });
        });
      
      // Save Visibility Settings
      const visibilityData = visibilityForm.getValues();
      const visibilityMap: Record<string, boolean> = {};
      visibilityData.visibilities.forEach(item => {
        visibilityMap[item.kpiKey] = item.isVisible;
      });
      const visibilityDocRef = doc(db, KPI_VISIBILITY_COLLECTION, user.uid);
      const visibilitySettingsToSave: Omit<KpiVisibilitySettings, 'id'> = {
        userId: user.uid,
        visibility: visibilityMap,
        lastUpdated: new Date().toISOString(),
      };
      const visibilityPromise = setDoc(visibilityDocRef, visibilitySettingsToSave, { merge: true });

      await Promise.all([...thresholdPromises, visibilityPromise]);
      toast({ title: "Success", description: "KPI settings saved." });
    } catch (error) {
      console.error("Error saving KPI settings:", error);
      toast({ title: "Error", description: "Could not save KPI settings.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight font-headline">KPI Settings</h1>
        <Button variant="outline" onClick={() => router.push('/dashboard')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center p-8">
          <FormLoader className="h-8 w-8 animate-spin text-primary" />
          <p className="ml-2 text-muted-foreground">Loading settings...</p>
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Settings className="h-5 w-5"/>Configure Thresholds</CardTitle>
              <CardDescription>Set your desired thresholds for dashboard KPIs. Lower values are generally better for rates/counts, higher for completion/attendance percentages.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...thresholdForm}>
                <form id="thresholdsForm" className="space-y-6"> {/* No onSubmit here, handled by master button */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                    {thresholdFields.map((field, index) => (
                      <Card key={field.id} className="p-3 bg-background shadow-card">
                        <h4 className="text-sm font-medium mb-2 text-primary">{field.title}</h4>
                          <div className="grid grid-cols-2 gap-3 items-end">
                              <FormField
                                control={thresholdForm.control}
                                name={`thresholds.${index}.value`}
                                render={({ field: itemField }) => (
                                  <FormItem>
                                    <FormLabel className="text-xs">Threshold Value</FormLabel>
                                    <FormControl>
                                      <Input
                                        type="number"
                                        step="any"
                                        placeholder={kpiInfoMap[field.kpiKey]?.unit === '%' ? "e.g., 90 (%)" : "e.g., 2.0"}
                                        {...itemField}
                                        value={itemField.value ?? ''}
                                      />
                                    </FormControl>
                                    {kpiInfoMap[field.kpiKey]?.unit === '%' && (
                                        <FormDescription className="text-xs">
                                          Enter a percentage value (0-100).
                                        </FormDescription>
                                      )}
                                    <FormMessage className="text-xs"/>
                                  </FormItem>
                                )}
                              />
                              <FormField
                                control={thresholdForm.control}
                                name={`thresholds.${index}.targetDirection`}
                                render={({ field: itemField }) => (
                                  <FormItem>
                                    <FormLabel className="text-xs">Target Is</FormLabel>
                                    <Select onValueChange={itemField.onChange} value={itemField.value}>
                                      <FormControl>
                                        <SelectTrigger className="text-xs h-9">
                                          <SelectValue placeholder="Select direction" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="below">Lower is Better</SelectItem>
                                        <SelectItem value="above">Higher is Better</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage className="text-xs"/>
                                  </FormItem>
                                )}
                              />
                          </div>
                      </Card>
                    ))}
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5" />Create your own KPI</CardTitle>
              <CardDescription>Custom KPIs are saved to your account and measured manually. Update the current value when your reporting period changes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={saveCustomKpi} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  <label className="block space-y-1.5 text-sm font-medium">KPI name
                    <Input required maxLength={80} value={customDraft.title} onChange={event => setCustomDraft(draft => ({ ...draft, title: event.target.value }))} placeholder="e.g. Corrective actions overdue" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Unit
                    <Input maxLength={20} value={customDraft.unit} onChange={event => setCustomDraft(draft => ({ ...draft, unit: event.target.value }))} placeholder="e.g. %, days, cases" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Current value
                    <Input required type="number" step="any" value={customDraft.currentValue} onChange={event => setCustomDraft(draft => ({ ...draft, currentValue: event.target.value }))} placeholder="Enter the latest value" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Target value
                    <Input required type="number" step="any" value={customDraft.targetValue} onChange={event => setCustomDraft(draft => ({ ...draft, targetValue: event.target.value }))} placeholder="Enter the target" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Target direction
                    <select value={customDraft.targetDirection} onChange={event => setCustomDraft(draft => ({ ...draft, targetDirection: event.target.value as 'above' | 'below' }))} className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                      <option value="below">Lower is better</option>
                      <option value="above">Higher is better</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium">Definition (optional)
                    <Input maxLength={240} value={customDraft.definition} onChange={event => setCustomDraft(draft => ({ ...draft, definition: event.target.value }))} placeholder="What this KPI measures" />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={isSavingCustom}>
                    {isSavingCustom ? <FormLoader className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    {customDraft.kpiKey ? "Update KPI" : "Add KPI"}
                  </Button>
                  {customDraft.kpiKey && <Button type="button" variant="outline" onClick={() => setCustomDraft(emptyCustomKpiDraft)}>Cancel editing</Button>}
                </div>
              </form>
              {customKpis.length === 0 ? <p className="text-sm text-muted-foreground">You have not created any custom KPIs yet.</p> : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {customKpis.map(item => (
                    <div key={item.kpiKey} className="rounded-lg border p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold">{item.title || item.kpiKey}</h3>
                          {item.definition && <p className="mt-1 text-sm text-muted-foreground">{item.definition}</p>}
                          <p className="mt-2 text-sm">Current: <strong>{item.currentValue}{item.unit ? " " + item.unit : ""}</strong> · Target: <strong>{item.value}{item.unit ? " " + item.unit : ""}</strong> ({item.targetDirection === "above" ? "higher" : "lower"} is better)</p>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox checked={item.isVisible !== false} onCheckedChange={checked => void toggleCustomKpiVisibility(item, checked === true)} />
                          Show on dashboard
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => editCustomKpi(item)}><Pencil className="mr-2 h-4 w-4" />Edit</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => void removeCustomKpi(item)}><Trash2 className="mr-2 h-4 w-4" />Delete</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Separator className="my-8" />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Eye className="h-5 w-5"/>Configure KPI Visibility</CardTitle>
              <CardDescription>Select which KPIs you want to display on your dashboard.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...visibilityForm}>
                <form id="visibilityForm" className="space-y-4"> {/* No onSubmit here */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {visibilityFields.map((field, index) => (
                      <FormField
                        key={field.id}
                        control={visibilityForm.control}
                        name={`visibilities.${index}.isVisible`}
                        render={({ field: itemField }) => (
                          <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-3 bg-background shadow">
                            <FormControl>
                              <Checkbox
                                checked={itemField.value}
                                onCheckedChange={itemField.onChange}
                              />
                            </FormControl>
                            <FormLabel className="text-sm font-normal cursor-pointer hover:text-primary transition-colors">
                              {visibilityForm.getValues(`visibilities.${index}.title`)}
                            </FormLabel>
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
          
          <div className="mt-8 flex justify-end">
            <Button onClick={onSaveSettings} disabled={isSaving} className="min-w-[150px]">
              {isSaving && <FormLoader className="mr-2 h-4 w-4 animate-spin" />}
              <Save className="mr-2 h-4 w-4"/> Save All Settings
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
