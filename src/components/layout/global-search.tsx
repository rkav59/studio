"use client";

import { useEffect, useMemo, useState } from "react";
import { recordTypes, searchRecordDescription } from "@/lib/record-presentation";
import { moduleFor, navigationAllowed, navigationTasks, registerDestinations } from "@/lib/workspace-navigation";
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
function asOption(hit: RecordHit): SearchOption {
  const href = recordHref(hit.category, hit.id);
  return { id: hit.category + ":" + hit.id, kind: "Record", title: hit.title === hit.category || hit.title === hit.id ? (recordTypes[hit.category]?.label ?? "Record") : hit.title, description: searchRecordDescription(hit.category, hit.details, hit.id), recordType: recordTypes[hit.category]?.label ?? "Record", reference: hit.id, href };
}
export function GlobalSearch({ pages }: { pages: Page[] }) {
  const router = useRouter();
  const { user, userProfile } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [input, setInput] = useState("");
  const searchKey = "workspace-search:" + JSON.stringify([user?.uid, userProfile?.organizationId, userProfile?.role]);
  useEffect(() => { try { setInput(sessionStorage.getItem(searchKey) ?? ""); } catch {} }, [searchKey]);

  const [term, setTerm] = useState("");
  useEffect(() => { const timer = window.setTimeout(() => setTerm(input.trim().slice(0, 100)), 250); return () => window.clearTimeout(timer); }, [input]);
  const records = useQuery({
    queryKey: ["workspace-search", user?.uid, userProfile?.organizationId, userProfile?.role, term],
    enabled: !!user && !!userProfile && term.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const client = getSupabase();
      const reference = /^CAPA-(\d+)$/i.exec(term);
      let capaQuery = client.from("audit_capas").select("id,number,title,status").limit(20);
      capaQuery = reference ? capaQuery.eq("number",Number(reference[1])) : capaQuery.ilike("title","%"+term.replace(/[\\%_]/g, value=>"\\"+value)+"%");
      const noHits = { data: [], error: null };
      const [records, capas, preTasks] = await Promise.all([
        client.rpc("search_workspace", { search_term: term }),
        navigationAllowed("/sheq-audit/capa", userProfile?.role) ? capaQuery : noHits,
        navigationAllowed("/risk-management/pre-task", userProfile?.role) ? client.rpc("search_pre_task_assessments", { search_term: term, status_filter: "", from_date: null, to_date: null, page_offset: 0 })
          .select("id,number,task_description,status").limit(20) : noHits,
      ]);
      if (records.error && capas.error && preTasks.error) throw records.error;
      const assessments = (preTasks.data ?? []) as { id: string; number: number; task_description: string; status: string }[];
      const hits: RecordHit[] = [...(records.data ?? []),
        ...assessments.map(p => ({ id: p.id, category: "pre_task_risk_assessments", title: "PTA-" + p.number + " · " + p.task_description, details: p.status.replaceAll("_", " ") })),
        ...(capas.data ?? []).map(c => ({ id: c.id, category: "auditCapas", title: "CAPA-" + c.number + " · " + c.title, details: c.status.replaceAll("_", " ") })),
      ];
      return { hits, partial: Boolean(records.error || capas.error || preTasks.error) };
    },
  });
  const options = useMemo(() => {
    if (!input.trim()) return [];
    const q = input.trim().toLowerCase();
    const tasks = navigationTasks(pages, userProfile?.role);
    const matches = (text: string) => text.toLowerCase().includes(q);
    const navigation: SearchOption[] = [...pages, ...registerDestinations(pages, userProfile?.role)]
      .filter(page => matches(page.label + " " + page.href))
      .map(page => ({ id: page.href, kind: "Page", title: page.label, description: moduleFor(page.href, pages)?.label ?? "Open page", href: page.href }));
    const actions: SearchOption[] = tasks.filter(task => matches(task.label + " " + task.keywords))
      .map(task => ({ id: task.href, kind: "Function", title: task.label, description: moduleFor(task.href, pages)?.label ?? "Open task", href: task.href }));
    if (matches("prepare management report") && userProfile) actions.push({ id: "report", kind: "Function", title: "Prepare management report", description: "Reporting", href: "/dashboard" });
    const seen = new Set<string>();
    const unique = [...actions, ...navigation].filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    const hits = term === input.trim().slice(0,100) ? records.data?.hits ?? [] : [];
    return [...unique, ...hits.filter(hit => hit.category !== "medicalTestRecords" && Object.hasOwn(recordTypes, hit.category)
      && navigationAllowed(recordTypes[hit.category].register, userProfile?.role) && moduleFor(recordTypes[hit.category].register, pages)).map(asOption)];
  }, [input, pages, records.data, term, userProfile]);
  const select = (option: SearchOption | null) => {
    if (!option) return;
    try { sessionStorage.setItem(searchKey, input); } catch {}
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
        {(records.isError || records.data?.partial) && <Alert severity="warning" sx={{ mt: 2 }}>Some record results are unavailable. Page search still works.</Alert>}
      </DialogContent>
    </Dialog>
    {(records.isError || records.data?.partial) && !mobileOpen && input.length >= 2 && <Box component="span" className="sr-only" role="status">Some record results are unavailable.</Box>}
  </>;
}

