"use client";

import { useEffect, useMemo, useState } from "react";
import { recordTypes, searchRecordDescription } from "@/lib/record-presentation";
import { recordHref } from "@/lib/audit-workflows";
import { useAuth } from "@/contexts/auth-context";
import { useRouter } from "next/navigation";
import { Alert, Autocomplete, Box, Dialog, DialogContent, DialogTitle, IconButton, InputAdornment, TextField, Typography } from "@mui/material";
import { SearchRounded } from "@mui/icons-material";
import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

type Page = { href: string; label: string };
type RecordHit = { id: string; category: string; title: string; details: string };
type SearchOption = { id: string; kind: "Page" | "Function" | "Record"; title: string; description: string; href: string; keywords?: string; recordType?: string; reference?: string };
const functions: SearchOption[] = [
  { id: "permits-to-work", kind: "Function", title: "Manage permits to work", description: "Permit to Work", href: "/permit-to-work", keywords: "PTW permits authorization supervision hot work internal contractor" },
  { id: "job-cards", kind: "Function", title: "Manage job cards", description: "Job Cards", href: "/job-cards", keywords: "work order maintenance safety checks internal contractor" },
  { id: "pre-task", kind: "Function", title: "Pre-task Risk Assessment", description: "Risk Management", href: "/risk-management/pre-task", keywords: "task permit job card team sign in sign out supervisor authorization" },
  { id: "audit-capa", kind: "Function", title: "Manage audit CAPA", description: "SHE Audits", href: "/sheq-audit/capa", keywords: "corrective preventive action nonconformance effectiveness closure" },
  { id: "risk-assessment", kind: "Function", title: "Create a risk assessment", description: "Risk Management", href: "/risk-management/assessments/new", keywords: "risk HIRA hazard assessment" },
  { id: "risk-register", kind: "Function", title: "Open the risk register", description: "Risk Management", href: "/risk-management", keywords: "risk register controls" },
  { id: "report", kind: "Function", title: "Prepare management report", description: "Administration", href: "/dashboard", keywords: "report AI safety" },
  { id: "ppe-products", kind: "Function", title: "Manage PPE items and products", description: "PPE Management", href: "/ppe-management", keywords: "product stock item equipment" },
  { id: "assets", kind: "Function", title: "View assets and maintenance", description: "Asset Maintenance", href: "/maintenance", keywords: "asset service job card" },
];
const recordPages: Record<string, string> = {
  incidents: "/risk-management", manualHazards: "/risk-management", manualRiskAssessments: "/risk-management", riskRegisterEntries: "/risk-management",
  sheqAudits: "/sheq-audit", sheMeetings: "/she-meetings", shePrograms: "/she-meetings",
  contractors: "/contractor-safety", permitsToWork: "/permit-to-work", jobCards: "/job-cards", ptwSupervisionRecords: "/permit-to-work",
  emergencyPlans: "/emergency-preparedness", emergencyResources: "/emergency-preparedness", mockDrills: "/emergency-preparedness",
  ppeItems: "/ppe-management", ppeIssuances: "/ppe-management", ppeInspections: "/ppe-management", ppeJobRoleMatrix: "/ppe-management",
  trainingCourses: "/training-competence", trainingRecords: "/training-competence", trainingJobRoleMatrix: "/training-competence",
  medicalTestRecords: "/health-monitoring", industrialHygieneSamples: "/health-monitoring", similarExposureGroups: "/health-monitoring", wellnessPrograms: "/health-monitoring",
  maintenance_assets: "/maintenance", environmental_readings: "/environmental-monitoring",
  kpiThresholds: "/dashboard/kpi-settings", userChecklistTemplates: "/checklist-templates",
};
function asOption(hit: RecordHit): SearchOption {
  const href = recordHref(hit.category, hit.id);
  return { id: hit.category + ":" + hit.id, kind: "Record", title: hit.title === hit.category || hit.title === hit.id ? (recordTypes[hit.category]?.label ?? "Record") : hit.title, description: searchRecordDescription(hit.category, hit.details, hit.id), recordType: recordTypes[hit.category]?.label ?? "Record", reference: hit.id, href };
}
export function GlobalSearch({ pages }: { pages: Page[] }) {
  const router = useRouter();
  const { user, userProfile } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [input, setInput] = useState("");
  useEffect(() => { try { setInput(sessionStorage.getItem("workspace-search:" + user?.uid + ":" + userProfile?.organizationId) ?? ""); } catch {} }, [user?.uid, userProfile?.organizationId]);

  const [term, setTerm] = useState("");
  useEffect(() => { const timer = window.setTimeout(() => setTerm(input.trim().slice(0, 100)), 250); return () => window.clearTimeout(timer); }, [input]);
  const records = useQuery({
    queryKey: ["workspace-search", user?.uid, userProfile?.organizationId, term],
    enabled: !!user && term.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc("search_workspace", { search_term: term });
      if (error) throw error;
      const client = getSupabase();
      const reference = /^CAPA-(\d+)$/i.exec(term);
      let capaQuery = client.from("audit_capas").select("id,number,title,status").limit(20);
      capaQuery = reference ? capaQuery.eq("number",Number(reference[1])) : capaQuery.ilike("title","%"+term.replace(/[\\%_]/g, value=>"\\"+value)+"%");
      const capas = await capaQuery;
      if (capas.error) throw capas.error;
      const preTasks = await client.rpc("search_pre_task_assessments", {search_term:term,status_filter:"",from_date:null,to_date:null,page_offset:0}).select("id,number,task_description,status").limit(20);
      if (preTasks.error) throw preTasks.error;
      const preTaskRows = (Array.isArray(preTasks.data) ? preTasks.data : []) as { id: string; number: number; task_description: string; status: string }[];
      return [...(data ?? []),...preTaskRows.map(p=>({id:p.id,category:"pre_task_risk_assessments",title:"PTA-"+p.number+" · "+p.task_description,details:p.status.replaceAll("_"," ")})),...(capas.data??[]).map(c=>({id:c.id,category:"auditCapas",title:"CAPA-"+c.number+" · "+c.title,details:c.status.replaceAll("_"," ")}))] as RecordHit[];
    },
  });
  const options = useMemo(() => {
    if (!input.trim()) return [];
    const q = input.trim().toLowerCase();
    const navigation: SearchOption[] = pages.filter(page => (page.label + " " + page.href).toLowerCase().includes(q))
      .map(page => ({ id: page.href, kind: "Page", title: page.label, description: "Open page", href: page.href }));
    const actions = functions.filter(item => (item.title + " " + item.description + " " + item.keywords).toLowerCase().includes(q));
    return [...navigation, ...actions, ...(term === input.trim().slice(0, 100) ? (records.data ?? []).map(asOption) : [])];
  }, [input, pages, records.data, term]);
  const select = (option: SearchOption | null) => {
    if (!option) return;
    try { sessionStorage.setItem("workspace-search:" + user?.uid + ":" + userProfile?.organizationId, input); } catch {}
    setMobileOpen(false);
    if (option.id === "report") window.dispatchEvent(new Event("sheiqpro:generate-report"));
    else router.push(option.href);
  };
  const field = (autoFocus = false) => <Autocomplete<SearchOption, false, false, false>
    value={null} options={options} inputValue={input} filterOptions={items => items}
    groupBy={item => item.kind === "Page" ? "Pages" : item.kind === "Function" ? "Functions" : "Records"}
    getOptionLabel={item => item.title} isOptionEqualToValue={(a, b) => a.id === b.id}
    onInputChange={(_, value, reason) => { if (reason === "input" || reason === "clear") setInput(value); }}
    onChange={(_, option) => select(option)}
    loading={records.isFetching} noOptionsText={input.length < 2 ? "Enter at least two characters to search records" : records.isFetching ? "Searching…" : "No matching pages or records"}
    sx={{ minWidth: 0, "& .MuiOutlinedInput-root": { bgcolor: "background.paper", borderRadius: 2.5 } }}
    renderInput={params => <TextField type="search" {...params} autoFocus={autoFocus} placeholder="Search workspace"
      inputProps={{ ...params.inputProps, "aria-label": "Search pages, functions and records" }}
      InputProps={{ ...params.InputProps, startAdornment: <InputAdornment position="start"><SearchRounded sx={{ color: "text.secondary", fontSize: 20 }} /></InputAdornment> }} />}
    renderOption={(props, option) => <li {...props} key={option.id}>
      <Box sx={{ minWidth: 0, width: "100%", py: 0.5 }}>{option.recordType && <Typography component="span" sx={{ display: "inline-block", mb: 0.5, px: 1, py: 0.25, borderRadius: 1, bgcolor: "action.hover", color: "text.secondary", fontSize: 11, fontWeight: 650 }}>{option.recordType}</Typography>}<Typography fontSize={14} fontWeight={650} sx={{ overflowWrap: "anywhere" }}>{option.title}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{option.description}</Typography>{option.reference && <Typography component="p" variant="caption" color="text.secondary" sx={{ mt: 0.25, overflowWrap: "anywhere" }}>Ref: {option.reference}</Typography>}</Box>
    </li>}
  />;
  return <>
    <Box sx={{ display: { xs: "none", sm: "block" }, width: { sm: 195, lg: 260 } }}>{field()}</Box>
    <IconButton aria-label="Search workspace" onClick={() => setMobileOpen(true)} sx={{ display: { sm: "none" } }}><SearchRounded /></IconButton>
    <Dialog open={mobileOpen} onClose={() => setMobileOpen(false)} fullWidth maxWidth="sm" aria-labelledby="workspace-search-title"
      PaperProps={{ sx: { maxHeight: "calc(100dvh - 32px)", overflowY: "auto" } }}>
      <DialogTitle id="workspace-search-title">Search workspace</DialogTitle>
      <DialogContent sx={{ pt: 1, pb: 3 }}>{field(mobileOpen)}
        {records.isError && <Alert severity="warning" sx={{ mt: 2 }}>Record search is unavailable. Page search still works.</Alert>}
      </DialogContent>
    </Dialog>
    {records.isError && !mobileOpen && input.length >= 2 && <Box component="span" className="sr-only" role="status">Record search is unavailable.</Box>}
  </>;
}

