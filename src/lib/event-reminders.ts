import { recordHref } from "@/lib/resource-links";
import type { SheMeeting, SheProgram } from "@/lib/types";
import { toIso } from "@/lib/supabase/serialization";
import type { WorkspacePreferences } from "@/lib/workspace-preferences";

export type EventReminder = { id: string; title: string; kind: string; date: number; href: string };
export function eventReminders(data: { meetings: SheMeeting[]; programs: SheProgram[] } | undefined, prefs: WorkspacePreferences["notifications"], now = new Date()): EventReminder[] {
  if (!data || !prefs.enabled) return [];
  const start = new Date(now); start.setHours(0,0,0,0);
  const end = new Date(start); end.setDate(end.getDate() + prefs.daysAhead + 1);
  const ms = (value: unknown) => { try { return Date.parse(toIso(value)); } catch { return NaN; } };
  return [
    ...(prefs.meetings ? data.meetings.map(m => ({ id: `meeting-${m.id}`, title: m.title, kind: "Meeting", href: recordHref("sheMeetings", m.id), date: ms(m.meetingDate) })) : []),
    ...(prefs.programmes ? data.programs.filter(p => p.status === "Planned" || p.status === "Ongoing").map(p => ({ id: `programme-${p.id}`, title: p.programName, kind: "Programme", href: recordHref("shePrograms", p.id), date: ms(p.startDate) })) : []),
  ].filter(item => Number.isFinite(item.date) && item.date >= start.getTime() && item.date < end.getTime()).sort((a,b) => a.date-b.date);
}
