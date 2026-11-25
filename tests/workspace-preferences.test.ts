import { test } from "node:test";
import assert from "node:assert/strict";
import { brandingSchema, defaultPreferences, isQuietTime, preferenceSchema } from "../src/lib/workspace-preferences";
import { eventReminders } from "../src/lib/event-reminders";
import type { SheMeeting, SheProgram } from "../src/lib/types";

test("workspace choices reject external redirects, duplicates and an empty dashboard", () => {
  for (const landingPage of ["https://example.com", "//example.com", "/user-management", "/settings", "javascript:alert(1)"])
    assert.equal(preferenceSchema.safeParse({ landingPage }).success, false);
  assert.equal(preferenceSchema.safeParse({ dashboardMetrics: [] }).success, false);
  assert.equal(preferenceSchema.safeParse({ dashboardMetrics: ["audits", "audits"] }).success, false);
  assert.equal(preferenceSchema.safeParse({ favourites: Array(7).fill("/dashboard") }).success, false);
  assert.equal(preferenceSchema.safeParse({ hub: { width: 1000 } }).success, false);
  assert.deepEqual(preferenceSchema.parse({}), defaultPreferences);
  assert.equal(defaultPreferences.hub.workspace, true);
  assert.equal(preferenceSchema.parse({ hub: { workspace: false } }).hub.workspace, false);
});
test("quiet hours handle overnight shifts and exact boundaries", () => {
  const prefs = { ...defaultPreferences.notifications, quietHours: true, quietStart: "20:00", quietEnd: "07:00" };
  const at = (hour: number, minute = 0) => new Date(2026, 10, 17, hour, minute);
  assert.equal(isQuietTime(prefs, at(20)), true);
  assert.equal(isQuietTime(prefs, at(6, 59)), true);
  assert.equal(isQuietTime(prefs, at(7)), false);
  assert.equal(isQuietTime(prefs, at(19, 59)), false);
  assert.equal(isQuietTime({ ...prefs, quietHours: false }, at(22)), false);
  assert.equal(isQuietTime({ ...prefs, quietStart: "08:00", quietEnd: "17:00" }, at(12)), true);
  assert.equal(preferenceSchema.safeParse({ notifications: { quietHours: true, quietStart: "07:00", quietEnd: "07:00" } }).success, false);
});
test("event reminders honour disabled categories, dates and cancelled programmes", () => {
  const now = new Date(2026, 10, 17, 12);
  const day = (n: number) => new Date(2026, 10, n, 12).toISOString();
  const data = {
    meetings: [{ id: "next", title: "Tomorrow", meetingDate: day(18) }, { id: "far", title: "Later", meetingDate: day(29) }, { id: "bad", meetingDate: "invalid" }] as SheMeeting[],
    programs: [{ id: "active", programName: "Campaign", status: "Planned", startDate: day(19) }, { id: "cancelled", status: "Cancelled", startDate: day(18) }] as SheProgram[],
  };
  assert.deepEqual(eventReminders(data, defaultPreferences.notifications, now).map(e => e.id), ["meeting-next", "programme-active"]);
  assert.equal(eventReminders(data, { ...defaultPreferences.notifications, enabled: false }, now).length, 0);
  assert.deepEqual(eventReminders(data, { ...defaultPreferences.notifications, meetings: false }, now).map(e => e.id), ["programme-active"]);
  assert.equal(eventReminders(data, { ...defaultPreferences.notifications, daysAhead: 1 }, now).length, 1);
});
test("branding accepts short raster logos and rejects SVG or remote URLs", () => {
  assert.equal(brandingSchema.safeParse({ name: "Site", tagline: "", logo_data_uri: "data:image/png;base64,aGVsbG8=" }).success, true);
  for (const logo_data_uri of ["https://example.com/logo.png", "data:image/svg+xml;base64,PHN2Zz4=", "javascript:alert(1)"])
    assert.equal(brandingSchema.safeParse({ name: "Site", tagline: "", logo_data_uri }).success, false);
  assert.equal(brandingSchema.safeParse({ name: " ", tagline: "", logo_data_uri: "" }).success, false);
});
