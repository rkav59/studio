import { db } from "./client";

export const maintenancePath = "/maintenance";
export const assetStatuses = { in_service: "In service", out_of_service: "Out of service", retired: "Retired" };
export const maintenanceKinds = { preventive: "Preventive", corrective: "Corrective", inspection: "Inspection" };
export const assetHref = (id: string) => `${maintenancePath}?asset=${encodeURIComponent(id)}`;
export const uuidPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export type AssetInput = {
  asset_tag: string; name: string; category: string; location: string;
  serial_number: string; status: keyof typeof assetStatuses; next_service_on: string | null; notes: string;
};
export type MaintenanceAsset = AssetInput & { id: string; version: number };
export type MaintenanceWork = {
  job_card_id: string; card_owner_id: string; card_number: string; kind: keyof typeof maintenanceKinds;
  status: "Draft" | "Issued" | "In Progress" | "Completed" | "Cancelled"; work_at: string; removed_at: string | null;
};

export async function loadMaintenanceAssets(organizationId: string) {
  const rows: MaintenanceAsset[] = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await db.client.from("maintenance_assets").select("*").eq("organization_id", organizationId)
      .order("asset_tag").order("id").range(offset, offset + 249);
    if (error) throw error;
    rows.push(...data as MaintenanceAsset[]);
    if (data.length < 250) return rows;
  }
}

export async function loadMaintenanceWork(organizationId: string, assetId: string, page: number) {
  const { data, error, count } = await db.client.from("maintenance_work_history").select("*", { count: "exact" })
    .eq("organization_id", organizationId).eq("asset_id", assetId)
    .order("work_at", { ascending: false }).order("job_card_id").range(page * 20, page * 20 + 19);
  if (error) throw error;
  return { rows: data as MaintenanceWork[], count: count ?? 0 };
}

export async function saveMaintenanceAsset(input: AssetInput, asset?: MaintenanceAsset) {
  const table = db.client.from("maintenance_assets");
  const request = asset ? table.update(input).eq("id", asset.id).eq("version", asset.version) : table.insert(input);
  const { data, error } = await request.select("id").maybeSingle();
  if (error?.code === "23505") throw new Error("This asset tag is already used in your organisation.");
  if (error) throw error;
  if (!data) throw new Error("This asset changed or is no longer editable. Reopen it to use the latest version.");
  return data.id as string;
}

export function maintenanceError(error: unknown, fallback: string) {
  return typeof error === "object" && error !== null && "message" in error && typeof error.message === "string" ? error.message : fallback;
}
