import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { RecordDocument } from "../src/components/records/record-document";
import { ManagementReportPreview } from "../src/components/records/management-report-preview";
import { fieldLabel, recordDate, recordSections, safeRecordLink, searchRecordDescription, visibleField } from "../src/lib/record-presentation";
import { Timestamp } from "../src/lib/supabase/serialization";
import { managementReportPdf, reportText, reportCounts, type ManagementReport } from "../src/lib/management-report";

test("record dates are readable and deterministic without converting numbers or references to dates", () => {
  assert.equal(recordDate("2026-11-29", "trainingDate"), "29 November 2026");
  assert.match(recordDate(Timestamp.fromDate(new Date("2026-11-29T09:30:00Z")), "timestamp")!, /29 November 2026.*09:30 UTC/);
  assert.equal(recordDate("bad", "reviewedAt"), null);
  assert.equal(recordDate(1234, "date"), null);
  assert.equal(recordDate("2026-11-29", "reference"), null);
  assert.equal(fieldLabel("ppeInspectionDate"), "PPE Inspection Date");
  assert.equal(safeRecordLink("javascript:alert(1)"), false);
  assert.equal(visibleField("secretaryName"), true, "Meeting secretary is business data, not a credential.");
  assert.equal(visibleField("clientSecret"), false);
});
test("record documents preserve full narrative and nested entries without raw JSON or technical identifiers", () => {
  const data = { hazardDescription: "Stacked cartons\nSecond line of observation", status: "Open", timestamp: "2026-11-29T09:30:00Z", isRecordable: false, actionItems: [{ description: "Separate pedestrian traffic", complete: true }, { description: "Verify barriers", complete: false }], userId: "PRIVATE-USER-ID", organizationId: "PRIVATE-ORG-ID", accessToken: "PRIVATE-TOKEN" };
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(RecordDocument, { category: "manualHazards", id: "HZ-001", data, local: true })));
  const text = dom.window.document.body.textContent!;
  assert.ok(text.includes("Stacked cartons\nSecond line of observation"));
  for (const expected of ["Observed hazard", "Separate pedestrian traffic", "Verify barriers", "Yes", "No", "HZ-001", "awaiting sync"]) assert.ok(text.includes(expected), expected);
  assert.ok(dom.window.document.querySelectorAll("section").length >= 3);
  for (const hidden of ["PRIVATE-USER-ID", "PRIVATE-ORG-ID", "PRIVATE-TOKEN", "hazardDescription", '[object Object]', '{"']) assert.ok(!text.includes(hidden), hidden);
  assert.equal(JSON.stringify(data.actionItems).includes("Verify barriers"), true);
  dom.window.close();
});
const report: ManagementReport = { rows: [], start: "2026-11-01", end: "2026-11-29", generated: "2026-11-29T09:30:00Z", scope: "My records", sample: false };
test("search result metadata distinguishes operational status from asset and monitoring locations", () => {
  assert.equal(searchRecordDescription("incidents", "Open", "one"), "Status: Open");
  assert.equal(searchRecordDescription("maintenance_assets", "FL-1 / Loading bay", "one"), "Asset / location: FL-1 / Loading bay");
  assert.equal(searchRecordDescription("environmental_readings", "Depot / Gate", "one"), "Site / monitoring point: Depot / Gate");
  assert.equal(searchRecordDescription("trainingRecords", "one", "one"), "Saved workspace record");
});
test("empty management reports reconcile counts and show an explicit empty register", () => {
  assert.equal(reportCounts(report).reduce((sum, entry) => sum + entry.count, 0), 0);
  const html = renderToStaticMarkup(React.createElement(ManagementReportPreview, { report }));
  assert.match(html, /No source records matched/);
  assert.match(reportText(report), /Total source records: 0/);
  assert.match(reportText(report), /01 November 2026 to 29 November 2026/);
});
test("long PDF reports paginate with repeating identity, page totals and the final source intact", () => {
  const rows = Array.from({ length: 35 }, (_, index) => ({ category: "incidents", id: `INC-${index + 1}`, date: "2026-11-29T09:30:00Z", classification: "Awaiting classification", title: `Observation ${index + 1}. ` + "Full source narrative and follow-up detail. ".repeat(20) + (index === 34 ? "FINAL-SOURCE-MARKER" : "") }));
  const full = { ...report, rows, sample: true };
  const pdf = managementReportPdf(full), output = pdf.output();
  assert.ok(pdf.getNumberOfPages() > 3);
  assert.ok(output.includes("FINAL-SOURCE-MARKER"));
  assert.ok(output.includes(`Page ${pdf.getNumberOfPages()} of ${pdf.getNumberOfPages()}`));
  assert.ok(output.includes("SAMPLE - NOT AN OPERATIONAL REPORT"));
  assert.equal(reportCounts(full).find(item => item.category === "incidents")!.count, 35);
  assert.ok(reportText(full).includes("INC-35"));
});
