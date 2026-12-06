import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { verifiedClient } from "@/lib/supabase/server";

export const teamsScopes = "offline_access https://graph.microsoft.com/User.Read https://graph.microsoft.com/OnlineMeetings.ReadWrite";
export const teamsCookie = "sheiqpro-teams-state";
export const roles = ["admin", "she_officer", "she_rep"];
export function teamsConfigured() {
  return Boolean(process.env.MICROSOFT_TEAMS_CLIENT_ID && process.env.MICROSOFT_TEAMS_CLIENT_SECRET && process.env.MICROSOFT_TEAMS_ENCRYPTION_KEY && process.env.NEXT_PUBLIC_APP_URL);
}
export function teamsDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Meeting connections are unavailable.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function teamsIdentity(authorization: string | null) {
  const { client, user } = await verifiedClient(authorization?.match(/^Bearer (.+)$/i)?.[1] ?? "");
  const { data: profile, error } = await client.from("profiles").select("organization_id,role,active").eq("id", user.id).single();
  if (error || !profile?.active || !roles.includes(profile.role)) throw new Error("Your role cannot manage meeting connections.");
  return { client, user, organizationId: profile.organization_id as string };
}
function encryptionKey() {
  const key = Buffer.from(process.env.MICROSOFT_TEAMS_ENCRYPTION_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("Meeting encryption is not configured.");
  return key;
}
export function seal(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}
export function unseal(value: string) {
  const data = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const pkce = (value: string) => createHash("sha256").update(value).digest("base64url");
export const nonce = () => randomBytes(32).toString("base64url");
export function callbackUrl() {
  return new URL("/api/integrations/microsoft-teams/callback", process.env.NEXT_PUBLIC_APP_URL!).toString();
}
export async function tokenRequest(values: Record<string, string>) {
  const response = await fetch("https://login.microsoftonline.com/organizations/oauth2/v2.0/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.MICROSOFT_TEAMS_CLIENT_ID!, client_secret: process.env.MICROSOFT_TEAMS_CLIENT_SECRET!, ...values }),
    signal: AbortSignal.timeout(20000), cache: "no-store",
  });
  if (!response.ok) throw new Error("Microsoft authorization failed. Reconnect your Teams account.");
  const result = await response.json();
  if (typeof result.access_token !== "string") throw new Error("Microsoft did not return an access token.");
  return result as { access_token: string; refresh_token?: string };
}
export async function graph(token: string, path: string, method = "GET", body?: unknown) {
  const response = await fetch("https://graph.microsoft.com/v1.0" + path, {
    method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000), cache: "no-store",
  });
  if (method === "DELETE" && response.status === 404) return null;
  if (!response.ok) throw new Error("Microsoft Teams could not complete this request. Check your Teams license, account permissions and connection.");
  return response.status === 204 ? null : response.json();
}
export async function teamsToken(userId: string, organizationId: string) {
  const db = teamsDb();
  const { data, error } = await db.from("microsoft_teams_connections").select("account_id,refresh_token").eq("user_id",userId).eq("organization_id",organizationId).single();
  if (error || !data) throw new Error("Connect your Microsoft Teams work or school account in Settings.");
  const token = await tokenRequest({ grant_type: "refresh_token", refresh_token: unseal(data.refresh_token), scope: teamsScopes });
  if (token.refresh_token) {
    const updated = await db.from("microsoft_teams_connections").update({ refresh_token: seal(token.refresh_token) })
      .eq("user_id",userId).eq("organization_id",organizationId).eq("refresh_token",data.refresh_token);
    if (updated.error) throw new Error("The Teams connection could not be updated.");
  }
  return { token: token.access_token, accountId: data.account_id as string };
}
