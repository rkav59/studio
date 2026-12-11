import { NextResponse } from "next/server";
import { z } from "zod";
import { billingDb } from "@/lib/billing/server";
import { chatHeaders, chatIdentity, ownedChat, smallJson } from "@/lib/mimo/chat-server";
import { canReviewMemory, type MemoryIdentity } from "@/lib/mimo/memory-server";
import type { ChatMessage } from "@/lib/mimo/chat-types";

export const runtime = "nodejs";

const uuid = z.string().uuid();
const fields = {
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(1500),
};
const version = { id: uuid, updatedAt: z.string().datetime({ offset: true }) };
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), scope: z.enum(["personal", "workspace"]), ...fields }).strict(),
  z.object({ action: z.literal("remember"), chatId: uuid, messageId: uuid, ...fields }).strict(),
  z.object({ action: z.literal("edit"), ...version, ...fields }).strict(),
  z.object({ action: z.literal("toggle"), ...version, enabled: z.boolean() }).strict(),
  z.object({ action: z.literal("delete"), ...version }).strict(),
  z.object({ action: z.literal("approve"), ...version }).strict(),
  z.object({ action: z.literal("settings"), enabled: z.boolean() }).strict(),
]);

const columns = "id,scope,kind,status,title,body,enabled,owner_id,updated_at";
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: chatHeaders });

export async function GET(request: Request) {
  let auth: MemoryIdentity;
  try { auth = await chatIdentity(request); } catch { return reply({ error: "Sign in to manage Mimo memory." }, 403); }
  const { organization_id: organization, role } = auth.profile;
  const owner = auth.user.id;
  const canReview = canReviewMemory(role);
  const db = billingDb();
  const records = () => db.from("mimo_memories").select(columns).eq("organization_id", organization);
  const personal = records().eq("scope", "personal").eq("owner_id", owner);
  const workspace = records().eq("scope", "workspace");
  if (!canReview) workspace.or(`and(status.eq.approved,enabled.eq.true),owner_id.eq.${owner}`);
  const [setting, privateRows, sharedRows] = await Promise.all([
    db.from("mimo_memory_settings").select("enabled").eq("organization_id", organization).eq("owner_id", owner).maybeSingle(),
    personal.order("updated_at", { ascending: false }).order("id"),
    role === "visitor" ? null : workspace.order("updated_at", { ascending: false }).order("id"),
  ]);
  if (setting.error || privateRows.error || sharedRows?.error) return reply({ error: "Could not load Mimo memory." }, 503);
  return reply({ enabled: setting.data?.enabled ?? true, canReview, canPropose: role !== "visitor", memories: [...(privateRows.data ?? []), ...(sharedRows?.data ?? [])] });
}

export async function POST(request: Request) {
  let auth: MemoryIdentity;
  try { auth = await chatIdentity(request); } catch { return reply({ error: "Sign in to manage Mimo memory." }, 403); }
  let input: z.infer<typeof command>;
  try { input = command.parse(await smallJson(request, 12000)); } catch { return reply({ error: "Check the memory title and content." }, 400); }
  const { organization_id: organization, role } = auth.profile;
  const owner = auth.user.id;
  const db = billingDb();
  const identity = { organization_id: organization, owner_id: owner };
  const records = db.from("mimo_memories");
  if (input.action === "settings") {
    const { error } = await db.from("mimo_memory_settings").upsert({ ...identity, enabled: input.enabled });
    return error ? reply({ error: "Could not change memory settings." }, 503) : reply({ ok: true });
  }

  const now = new Date().toISOString();
  if (input.action === "create" || input.action === "remember") {
    const workspace = input.action === "create" && input.scope === "workspace";
    if (workspace && role === "visitor") return reply({ error: "Workspace membership is required to propose a memory." }, 403);
    let source = {};
    if (input.action === "remember") {
      const chat = await ownedChat(auth, input.chatId).catch(() => null);
      if (!chat || chat.temporary || !(chat.messages as ChatMessage[]).some(message => message.id === input.messageId && message.role === "user" && message.status === "complete")) {
        return reply({ error: "Choose one of your messages in a saved chat." }, 403);
      }
      source = { source_chat_id: input.chatId, source_message_id: input.messageId };
    }
    const { error } = await records.insert({
      ...identity, ...source, title: input.title, body: input.body,
      scope: workspace ? "workspace" : "personal",
      status: workspace ? "pending" : "approved",
      kind: workspace ? "convention" : input.action === "remember" ? "correction" : "preference",
    });
    if (error?.code === "23505") return reply({ error: "A personal memory already uses that title. Edit it in Manage memory." }, 409);
    return error ? reply({ error: "Could not save memory." }, 503) : reply({ ok: true });
  }

  const { data: row, error: lookupError } = await records.select(columns)
    .eq("organization_id", organization).eq("id", input.id).maybeSingle();
  if (lookupError) return reply({ error: "Could not load the memory." }, 503);
  const reviewer = canReviewMemory(role);
  const permitted = row && (row.scope === "personal"
    ? row.owner_id === owner && input.action !== "approve"
    : reviewer || (role !== "visitor" && row.status === "pending" && row.owner_id === owner && ["edit", "delete"].includes(input.action)));
  if (!permitted || !row) return reply({ error: "This memory is unavailable." }, 404);
  if (input.action === "approve" && (row.scope !== "workspace" || row.status !== "pending")) {
    return reply({ error: "Only pending workspace memories can be approved." }, 409);
  }
  if (input.action === "toggle" && row.status !== "approved") return reply({ error: "Approve this memory before changing its availability." }, 409);

  let update = {};
  if (input.action === "edit") update = {
    title: input.title, body: input.body,
    ...(row.scope === "workspace" ? { status: "pending", reviewed_by: null, enabled: true } : {}),
  };
  if (input.action === "approve") update = { status: "approved", reviewed_by: owner };
  if (input.action === "toggle") update = { enabled: input.enabled };
  const mutation = input.action === "delete" ? records.delete() : records.update({ ...update, updated_at: now });
  const { data, error } = await mutation.eq("organization_id", organization).eq("id", input.id)
    .eq("updated_at", input.updatedAt).select("id").maybeSingle();
  if (error?.code === "23505") return reply({ error: "A personal memory already uses that title." }, 409);
  if (error) return reply({ error: "Could not update memory." }, 503);
  return data ? reply({ ok: true }) : reply({ error: "This memory changed. Reopen Manage memory and try again." }, 409);
}
