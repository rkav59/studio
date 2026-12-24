"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, IconButton, MenuItem, Stack, Switch, TextField, Typography } from "@mui/material";
import { ArrowUpwardRounded, ArrowDownwardRounded, RestartAltRounded, SaveOutlined } from "@mui/icons-material";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { isIndividualPlan, useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";
import type { UserRole } from "@/lib/types";
import { dashboardSectionOrder } from "@/lib/dashboard-overview";
import { navigationAllowed } from "@/lib/workspace-navigation";
import { defaultPreferences, metricOptions, preferenceSchema, sectionOptions, quickAccessPages, workspacePages, type WorkspacePreferences } from "@/lib/workspace-preferences";

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return <Box id={id} component="section" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 2, scrollMarginTop: 100 }}>
    <Typography component="h2" variant="h6">{title}</Typography><Typography color="text.secondary" variant="body2" sx={{ mb: 3, mt: 0.5 }}>{description}</Typography>{children}
  </Box>;
}
export function PreferencesForm({ initial, section, role }: { role?: UserRole; initial: WorkspacePreferences; section?: "workspace" | "guide" | "notifications" | "accessibility" }) {
  const router = useRouter();
  const firstSetup = !initial.setupCompleted;
  const { save, isSaving } = useWorkspacePreferences();
  const billing = useBillingStatus();
  const showOrganisation = !BILLING_ENABLED || (!billing.isPending && !billing.isError && !isIndividualPlan(billing.data?.plan));
  const [draft, setDraft] = useState(initial);
  const previousInitial = useRef(initial);
  useEffect(() => {
    const previous = previousInitial.current;
    setDraft(current => {
      if (JSON.stringify(current) === JSON.stringify(previous)) return initial;
      // Keep unsaved form edits, but reflect a header toggle when this field was untouched.
      return current.guide.enabled === previous.guide.enabled
        ? { ...current, guide: initial.guide }
        : current;
    });
    previousInitial.current = initial;
  }, [initial]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  const patch = (value: Partial<WorkspacePreferences>) => { setDraft(d => ({ ...d, ...value })); setMessage(""); setError(""); };
  const toggle = <T extends string,>(list: T[], value: T) => list.includes(value) ? list.filter(item => item !== value) : [...list, value];
  const restoreDefaults = () => {
    if (section === "workspace") patch({
      landingPage: defaultPreferences.landingPage,
      favourites: [...defaultPreferences.favourites],
      dashboardMetrics: [...defaultPreferences.dashboardMetrics],
      dashboardSections: [...defaultPreferences.dashboardSections],
      dashboardSectionOrder: undefined,
      hideDashboardActivity: false,
    });
    else if (section === "guide") patch({ guide: structuredClone(defaultPreferences.guide) });
    else if (section === "notifications") patch({ notifications: structuredClone(defaultPreferences.notifications) });
    else if (section === "accessibility") patch({ display: structuredClone(defaultPreferences.display) });
    else patch({ ...structuredClone(defaultPreferences), dashboardSectionOrder: undefined });
  };
  const moveMetric = (index: number, change: number) => {
    const metrics = [...draft.dashboardMetrics]; [metrics[index], metrics[index + change]] = [metrics[index + change], metrics[index]];
    patch({ dashboardMetrics: metrics });
  };
  const sections = dashboardSectionOrder(role, draft.dashboardSectionOrder);
  const moveSection = (index: number, change: number) => {
    const order = [...sections];
    [order[index], order[index + change]] = [order[index + change], order[index]];
    patch({ dashboardSectionOrder: order });
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    const parsed = preferenceSchema.safeParse(draft);
    if (!parsed.success) { setError(parsed.error.issues.map(i => i.message).join(" ")); return; }
    try { const completed = { ...parsed.data, setupCompleted: true }; await save(completed); setDraft(completed); setMessage("Your preferences are saved across devices."); if (firstSetup) router.replace(completed.landingPage); }
    catch { setError("Your settings could not be saved. Your changes are still here; please try again."); }
  }
  return <Box component="form" onSubmit={submit} sx={{ minWidth: 0 }}>
    <fieldset disabled={isSaving} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <Stack spacing={3}>
        {(!section || section === "workspace") && <Section id="workspace" title="My workspace" description="Choose where you start and keep your most-used pages close.">
          <TextField select fullWidth label="Default landing page" value={draft.landingPage} onChange={e => patch({ landingPage: e.target.value })} sx={{ mb: 2 }}>{workspacePages.filter(([path]) => !role || navigationAllowed(path, role)).map(([path, label]) => <MenuItem key={path} value={path}>{label}</MenuItem>)}</TextField>
          <Typography component="h3" fontWeight={700} fontSize={14}>Quick Access pages (up to six)</Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, mt: 1 }}>{quickAccessPages.filter(page => (!role || navigationAllowed(page.href, role)) && (workspacePages.some(([href]) => href === page.href) || draft.favourites.includes(page.href))).map(({ href: path, label }) => <FormControlLabel key={path} sx={{ minWidth: 0, "& .MuiFormControlLabel-label": { overflowWrap: "anywhere" } }} label={label} control={<Checkbox checked={draft.favourites.includes(path)} disabled={!draft.favourites.includes(path) && draft.favourites.length >= 6} onChange={() => patch({ favourites: toggle(draft.favourites, path) })} />} />)}</Box>
          <Divider sx={{ my: 2 }} /><Typography component="h3" fontWeight={700} fontSize={14}>Dashboard indicators</Typography>
          <Typography variant="body2" color="text.secondary">Keep at least one indicator. The first selected KPI is highlighted and given more space; use the arrows to set the priority.</Typography>
          <Stack>{metricOptions.map(([key, label]) => <FormControlLabel key={key} label={label} control={<Checkbox checked={draft.dashboardMetrics.includes(key)} disabled={draft.dashboardMetrics.length === 1 && draft.dashboardMetrics.includes(key)} onChange={() => patch({ dashboardMetrics: toggle(draft.dashboardMetrics, key) })} />} />)}</Stack>
          <Stack spacing={1} sx={{ mt: 1 }}>{draft.dashboardMetrics.map((key, index) => <Stack key={key} direction="row" spacing={0.5} alignItems="center" sx={{ p: 1, border: 1, borderColor: "divider", borderRadius: 2 }}>
            <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontSize: 14 }}>{index + 1}. {metricOptions.find(([id]) => id === key)?.[1]}</Typography>
            <IconButton aria-label={`Move ${metricOptions.find(([id]) => id === key)?.[1]} up`} disabled={index === 0} onClick={() => moveMetric(index, -1)}><ArrowUpwardRounded fontSize="small" /></IconButton>
            <IconButton aria-label={`Move ${metricOptions.find(([id]) => id === key)?.[1]} down`} disabled={index === draft.dashboardMetrics.length - 1} onClick={() => moveMetric(index, 1)}><ArrowDownwardRounded fontSize="small" /></IconButton>
          </Stack>)}</Stack>
          <Typography component="h3" fontWeight={700} fontSize={14} sx={{ mt: 3 }}>Dashboard sections</Typography>
          <Typography variant="body2" color="text.secondary">Choose and reorder the sections below your priority work and key indicators.</Typography>
          <Stack sx={{ mt: 1 }}>
            {sections.map((key, index) => (
              <Stack key={key} direction="row" alignItems="center" sx={{ minWidth: 0 }}>
                <FormControlLabel sx={{ flex: 1, minWidth: 0, mr: 0 }} label={sectionOptions[key]}
                  control={<Checkbox checked={key === "recent" ? !draft.hideDashboardActivity : draft.dashboardSections.includes(key)}
                    onChange={() => patch(key === "recent" ? { hideDashboardActivity: !draft.hideDashboardActivity } : { dashboardSections: toggle(draft.dashboardSections, key) })} />} />
                <IconButton type="button" aria-label={`Move ${sectionOptions[key]} up`} disabled={index === 0} onClick={() => moveSection(index, -1)} sx={{ width: 44, height: 44 }}><ArrowUpwardRounded fontSize="small" /></IconButton>
                <IconButton type="button" aria-label={`Move ${sectionOptions[key]} down`} disabled={index === sections.length - 1} onClick={() => moveSection(index, 1)} sx={{ width: 44, height: 44 }}><ArrowDownwardRounded fontSize="small" /></IconButton>
              </Stack>
            ))}
          </Stack>
        </Section>}
        {(!section || section === "guide") && <Section id="guide" title="Guide Mode" description="Show short, contextual steps as you work through SHEiQpro. After your first sign-in, turn Guide Mode on or off here.">
          <FormControlLabel label="Show Guide Mode" control={<Switch checked={draft.guide.enabled} onChange={(_, enabled) => patch({ guide: { ...draft.guide, enabled } })} />} />
        </Section>}
        {(!section || section === "notifications") && <Section id="notifications" title="Notification preferences" description="Control the upcoming-event reminders in your notification centre. Quiet hours use the local time on this device.">
          <Stack spacing={2}>
            <FormControlLabel label="Show pop-up notifications" control={<Switch checked={draft.notifications.popups} onChange={(_, popups) => patch({ notifications: { ...draft.notifications, popups } })} />} />
            <FormControlLabel label="Enable in-app event reminders" control={<Switch checked={draft.notifications.enabled} onChange={(_, enabled) => patch({ notifications: { ...draft.notifications, enabled } })} />} />
            <FormControlLabel label="Meeting reminders" control={<Switch checked={draft.notifications.meetings} onChange={(_, meetings) => patch({ notifications: { ...draft.notifications, meetings } })} />} />
            <FormControlLabel label="Programme reminders" control={<Switch checked={draft.notifications.programmes} onChange={(_, programmes) => patch({ notifications: { ...draft.notifications, programmes } })} />} />
            <TextField select fullWidth label="Show reminders for the next" value={draft.notifications.daysAhead} onChange={e => patch({ notifications: { ...draft.notifications, daysAhead: Number(e.target.value) as 1 | 3 | 7 } })}>{[1,3,7].map(days => <MenuItem key={days} value={days}>{days} {days === 1 ? "day" : "days"}</MenuItem>)}</TextField>
            <FormControlLabel label="Mute reminders during quiet hours" control={<Switch checked={draft.notifications.quietHours} onChange={(_, quietHours) => patch({ notifications: { ...draft.notifications, quietHours } })} />} />
            {draft.notifications.quietHours && <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
              <TextField type="time" label="Quiet hours start" InputLabelProps={{ shrink: true }} value={draft.notifications.quietStart} onChange={e => patch({ notifications: { ...draft.notifications, quietStart: e.target.value } })} />
              <TextField type="time" label="Quiet hours end" InputLabelProps={{ shrink: true }} value={draft.notifications.quietEnd} onChange={e => patch({ notifications: { ...draft.notifications, quietEnd: e.target.value } })} />
            </Box>}
          </Stack>
        </Section>}
        {(!section || section === "accessibility") && <Section id="accessibility" title="Display and accessibility" description="Choose comfortable reading and spacing. Touch targets remain at least 44 pixels.">
          <Stack spacing={2}>
            <TextField select label="Text size" value={draft.display.textSize} onChange={e => patch({ display: { ...draft.display, textSize: e.target.value as "standard" | "large" } })}><MenuItem value="standard">Standard</MenuItem><MenuItem value="large">Large</MenuItem></TextField>
            <TextField select label="Dashboard and table spacing" value={draft.display.density} onChange={e => patch({ display: { ...draft.display, density: e.target.value as "comfortable" | "compact" } })}><MenuItem value="comfortable">Comfortable</MenuItem><MenuItem value="compact">Compact</MenuItem></TextField>
            <FormControlLabel label="Reduce animations and motion" control={<Switch checked={draft.display.reducedMotion} onChange={(_, reducedMotion) => patch({ display: { ...draft.display, reducedMotion } })} />} />
          </Stack>
        </Section>}
        <Box aria-live="polite">{message && <Alert severity="success">{message}</Alert>}{error && <Alert severity="error">{error}</Alert>}</Box>
        <div className="form-actions pb-2">
          <Button type="submit" variant="contained" startIcon={<SaveOutlined />} disabled={(!dirty && !firstSetup) || isSaving}>{isSaving ? "Saving preferences..." : firstSetup ? "Use these settings and continue" : "Save preferences"}</Button>
          <Button type="button" variant="outlined" startIcon={<RestartAltRounded />} onClick={restoreDefaults}>Restore default choices</Button>
          {dirty && <Chip size="small" label="Unsaved changes" />}
        </div>
      </Stack>
    </fieldset>
  </Box>;
}


