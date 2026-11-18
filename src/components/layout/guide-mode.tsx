"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Box, Button, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { CloseRounded, NavigateBeforeRounded, NavigateNextRounded, OpenInNewRounded } from "@mui/icons-material";
import { usePathname } from "next/navigation";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";

type Step = { title: string; detail: string; action?: { label: string; href: string } };
type Guide = { title: string; intro: string; steps: Step[] };

const guides: Record<string, Guide> = {
  "/dashboard": {
    title: "Getting started", intro: "Choose a task to begin. Guide Mode will show steps relevant to the page you open.",
    steps: [
      { title: "Report an event", detail: "Record an incident, near miss or hazard observation promptly and factually.", action: { label: "Open event form", href: "/risk-management/incidents/new" } },
      { title: "Assess a risk", detail: "Identify the activity, hazards, people exposed and existing controls before scoring risk.", action: { label: "Open risk management", href: "/risk-management" } },
      { title: "Review an audit", detail: "Plan an audit, work through its checklist and assign actions for findings.", action: { label: "Open SHEQ audits", href: "/sheq-audit" } },
    ],
  },
  "/risk-management": {
    title: "Risk management", intro: "Follow the sequence that matches your task; check your organisation's procedure before final approval.",
    steps: [
      { title: "Record the observation", detail: "Capture what happened or what could happen, where it occurred and who reported it.", action: { label: "Log an event", href: "/risk-management/incidents/new" } },
      { title: "Identify hazards", detail: "Describe the activity and specific source of harm. Include the location and potential consequences.", action: { label: "Add a hazard", href: "/risk-management/hazards/new" } },
      { title: "Assess and control", detail: "Consider people exposed, existing controls, likelihood and severity. Assign additional controls and owners.", action: { label: "New assessment", href: "/risk-management/assessments/new" } },
      { title: "Track the register", detail: "Set review dates and verify that assigned controls have been completed before closing a risk.", action: { label: "Add register entry", href: "/risk-management/risk-register/new" } },
    ],
  },
  "/risk-management/incidents/new": {
    title: "Report an event", intro: "Use observed facts. You can add investigation findings after the initial report.",
    steps: [
      { title: "Classify the event", detail: "Select Incident, Near Miss or Hazard and enter the occurrence date and time." },
      { title: "Describe the facts", detail: "Explain what happened, the precise location, department and person reporting." },
      { title: "Record the impact", detail: "Select classification and severity where known. Only mark recordable, fatality or lost days when verified." },
      { title: "Save and follow up", detail: "Review the details and save. If offline capture is available, confirm the report has synced before treating it as submitted." },
    ],
  },
  "/risk-management/hazards/new": {
    title: "Identify a hazard", intro: "Describe a specific hazard before deciding how to control it.",
    steps: [
      { title: "Name the activity", detail: "State the work or process being observed." },
      { title: "Describe the hazard", detail: "Identify the source of harm and plausible consequences, using concrete terms." },
      { title: "Locate and date it", detail: "Record the exact location, date and person who identified it." },
      { title: "Save and assess", detail: "Save the hazard and create an assessment where further evaluation is needed." },
    ],
  },
  "/risk-management/assessments/new": {
    title: "Build a risk assessment", intro: "Work from the activity and existing controls through to actions and review.",
    steps: [
      { title: "Define the scope", detail: "Identify the activity, location, people exposed and assessment date." },
      { title: "Review existing controls", detail: "List safeguards already in place before assigning likelihood and severity." },
      { title: "Set actions", detail: "Choose additional controls, owners and realistic due dates." },
      { title: "Review the result", detail: "Check residual risk and arrange approval and future review under your organisation's procedure." },
    ],
  },
  "/risk-management/risk-register/new": {
    title: "Add to the risk register", intro: "Use the register to track ownership, treatment and review.",
    steps: [
      { title: "Identify the risk", detail: "Describe the hazard, activity and possible consequence clearly." },
      { title: "Rate the risk", detail: "Apply your organisation's likelihood and severity criteria consistently." },
      { title: "Assign treatment", detail: "Record controls, an accountable owner and a due date." },
      { title: "Schedule review", detail: "Set a review date and retain evidence when changing status." },
    ],
  },
  "/sheq-audit": {
    title: "Run a SHEQ audit", intro: "Use the approved audit scope and checklist for your organisation.",
    steps: [
      { title: "Plan the audit", detail: "Select the type, scope, date and responsible auditor." },
      { title: "Collect evidence", detail: "Work through the checklist and note objective observations." },
      { title: "Record findings", detail: "Describe nonconformities with evidence, severity and corrective action owners." },
      { title: "Verify closeout", detail: "Check that actions are completed and effective before closing findings." },
    ],
  },
  "/ppe-management": {
    title: "Manage PPE", intro: "Check suitability, condition, issue and follow-up.",
    steps: [
      { title: "Confirm the requirement", detail: "Use the job role matrix and task hazards to identify required PPE." },
      { title: "Inspect condition", detail: "Check the item against the applicable inspection checklist.", action: { label: "New PPE inspection", href: "/ppe-management/inspections/new" } },
      { title: "Record issue or action", detail: "Document issue to the worker, defects and replacements where needed." },
    ],
  },
  "/ppe-management/inspections/new": {
    title: "Inspect PPE", intro: "Record the actual condition of the selected item.",
    steps: [
      { title: "Select the item", detail: "Confirm its identity and assigned user or location." },
      { title: "Check each criterion", detail: "Inspect condition and record defects with clear findings." },
      { title: "Choose the outcome", detail: "Set the overall status and next inspection date where required." },
      { title: "Save and isolate defects", detail: "Save the inspection and follow your procedure to remove defective PPE from use." },
    ],
  },
};

export function guideForPath(pathname: string): Guide {
  if (guides[pathname]) return guides[pathname];
  if (pathname.startsWith("/risk-management/")) return guides["/risk-management"];
  if (pathname.startsWith("/ppe-management/")) return guides["/ppe-management"];
  return {
    title: "Explore this page", intro: "Use this guide to stay oriented while you work.",
    steps: [
      { title: "Review the page", detail: "Check the records and actions available for your role." },
      { title: "Complete the task", detail: "Enter factual details and review required fields before saving." },
      { title: "Verify the result", detail: "Confirm that the saved record appears and follow up on outstanding actions." },
    ],
  };
}

export function GuideMode() {
  const pathname = usePathname();
  const { preferences, save, isSaving } = useWorkspacePreferences();
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState("");
  const guide = guideForPath(pathname);
  useEffect(() => { setStepIndex(0); }, [pathname]);
  if (!preferences.guide.enabled) return null;
  const index = Math.min(stepIndex, guide.steps.length - 1);
  const step = guide.steps[index];
  const close = async () => {
    setError("");
    try { await save({ ...preferences, guide: { enabled: false } }); }
    catch { setError("Guide Mode could not be turned off. Try again."); }
  };
  return (
    <Card component="section" aria-label="Guide Mode" sx={{ mb: 3, borderRadius: 3, border: 1, borderColor: "divider", boxShadow: "0 8px 24px rgba(33,57,93,0.06)" }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 }, "&:last-child": { pb: { xs: 2, sm: 3 } } }}>
        <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ minWidth: 0 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Chip label="Guide Mode" size="small" color="primary" variant="outlined" />
            <Typography component="h2" variant="h6" sx={{ mt: 1 }}>{guide.title}</Typography>
            <Typography variant="body2" color="text.secondary">{guide.intro}</Typography>
          </Box>
          <Button type="button" aria-label="Turn off Guide Mode" onClick={() => void close()} disabled={isSaving} startIcon={<CloseRounded />} sx={{ minHeight: 44, flexShrink: 0 }}>Exit</Button>
        </Stack>
        <Box sx={{ mt: 2 }} aria-live="polite">
          <Typography variant="caption" color="text.secondary">Step {index + 1} of {guide.steps.length}</Typography>
          <LinearProgress variant="determinate" value={((index + 1) / guide.steps.length) * 100} aria-label="Guide step position" sx={{ mt: 0.5, mb: 2, borderRadius: 2 }} />
          <Typography component="h3" fontWeight={700}>{step.title}</Typography>
          <Typography variant="body2" sx={{ mt: 0.5, maxWidth: 760 }}>{step.detail}</Typography>
          {step.action && <Button component={Link} href={step.action.href} endIcon={<OpenInNewRounded />} sx={{ mt: 1, minHeight: 44 }}>{step.action.label}</Button>}
        </Box>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 2 }}>
          <Button type="button" variant="outlined" startIcon={<NavigateBeforeRounded />} disabled={index === 0} onClick={() => setStepIndex(index - 1)} sx={{ minHeight: 44 }}>Previous</Button>
          <Button type="button" variant="contained" endIcon={<NavigateNextRounded />} disabled={index === guide.steps.length - 1} onClick={() => setStepIndex(index + 1)} sx={{ minHeight: 44 }}>Next step</Button>
        </Stack>
        {error && <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>{error}</Typography>}
      </CardContent>
    </Card>
  );
}
