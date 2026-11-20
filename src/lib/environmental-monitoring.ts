export const monitoringCategories = {
  air: "Air and emissions", water: "Water and effluent", noise: "Environmental noise",
  soil: "Soil", waste: "Waste", energy: "Energy", other: "Other",
};

export const monitoringStatuses = {
  scheduled: "Scheduled", overdue: "Overdue", no_limit: "No limit set",
  outside_limit: "Outside limits", within_limits: "Within limits",
};

export type ReadingInput = {
  category: keyof typeof monitoringCategories;
  site: string;
  monitoring_point: string;
  parameter: string;
  unit: string;
  due_on: string | null;
  sampled_on: string | null;
  result: number | null;
  lower_limit: number | null;
  upper_limit: number | null;
  limit_reference: string;
  method: string;
  notes: string;
  follow_up: string;
};

export type EnvironmentalReading = ReadingInput & {
  id: string;
  created_by: string;
  version: number;
  status: Exclude<keyof typeof monitoringStatuses, "overdue">;
};

export function readingStatus(reading: EnvironmentalReading, today: string): keyof typeof monitoringStatuses {
  return reading.status === "scheduled" && reading.due_on && reading.due_on < today ? "overdue" : reading.status;
}

export function readingInput(form: FormData): ReadingInput {
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const numeric = (key: string) => {
    const text = value(key);
    if (!text) return null;
    const number = Number(text);
    if (!Number.isFinite(number) || Math.abs(number) > 1e18) throw new Error("Enter a valid measurement or limit.");
    return number;
  };
  const category = value("category");
  if (!Object.hasOwn(monitoringCategories, category)) throw new Error("Select a monitoring category.");
  const due_on = value("due_on") || null;
  const sampled_on = value("sampled_on") || null;
  const result = numeric("result");
  const lower_limit = numeric("lower_limit");
  const upper_limit = numeric("upper_limit");
  const limit_reference = value("limit_reference");
  if (!due_on && !sampled_on) throw new Error("Enter a due date or a sampling date.");
  if ((sampled_on === null) !== (result === null)) throw new Error("Enter both the sampling date and the measured result.");
  if (lower_limit !== null && upper_limit !== null && lower_limit > upper_limit) throw new Error("The lower limit must be at or below the upper limit.");
  if ((lower_limit !== null || upper_limit !== null) && !limit_reference) throw new Error("Enter the permit, standard or internal target that defines these limits.");
  const site = value("site"), monitoring_point = value("monitoring_point"), parameter = value("parameter"), unit = value("unit");
  if (!site || !monitoring_point || !parameter || !unit) throw new Error("Enter a site, monitoring point, parameter and unit.");
  return { category: category as ReadingInput["category"], site, monitoring_point, parameter, unit, due_on, sampled_on, result,
    lower_limit, upper_limit, limit_reference, method: value("method"), notes: value("notes"), follow_up: value("follow_up") };
}

export function monitoringCsv(readings: EnvironmentalReading[], today: string) {
  const header = ["Category", "Site", "Monitoring point", "Parameter", "Unit", "Due date", "Sampling date", "Result", "Lower limit",
    "Upper limit", "Limit reference", "Method", "Status", "Notes", "Follow-up"];
  const values = readings.map(row => [monitoringCategories[row.category], row.site, row.monitoring_point, row.parameter,
    row.unit, row.due_on, row.sampled_on, row.result, row.lower_limit, row.upper_limit, row.limit_reference, row.method,
    monitoringStatuses[readingStatus(row, today)], row.notes, row.follow_up]);
  return [header, ...values].map(row => row.map(value => {
    let text = String(value ?? "");
    if (typeof value === "string" && /^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
    return `"${text.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
}
