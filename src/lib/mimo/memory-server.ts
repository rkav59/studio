import "server-only";

import { billingDb } from "@/lib/billing/server";
import type { chatIdentity } from "./chat-server";
import type { Memory } from "./memory-types";
import { selectMemories } from "./memory-relevance";

export type MemoryIdentity = Awaited<ReturnType<typeof chatIdentity>>;
export const canReviewMemory = (role: string) => ["admin", "she_officer"].includes(role);

export async function retrieveMemories(
  auth: MemoryIdentity, prompt: string, useWorkspace: boolean,
) {
  const db = billingDb();
  const organization = auth.profile.organization_id;
  const owner = auth.user.id;
  const settings = await db.from("mimo_memory_settings").select("enabled")
    .eq("organization_id", organization).eq("owner_id", owner).maybeSingle();
  if (settings.error) throw settings.error;
  if (settings.data?.enabled === false) return [];

  const query = () => db.from("mimo_memories").select("title,body,scope,kind")
    .eq("organization_id", organization).eq("status", "approved").eq("enabled", true)
    .order("updated_at", { ascending: false }).order("id").limit(200);
  const [personal, workspace] = await Promise.all([
    query().eq("scope", "personal").eq("owner_id", owner),
    useWorkspace && auth.profile.role !== "visitor" ? query().eq("scope", "workspace") : null,
  ]);
  if (personal.error || workspace?.error) throw personal.error ?? workspace?.error;
  return selectMemories([...(personal.data ?? []), ...(workspace?.data ?? [])] as Pick<Memory, "title" | "body" | "scope" | "kind">[], prompt);
}
