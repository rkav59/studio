import { NextResponse } from "next/server";
import { z } from "zod";
import { billingDb } from "@/lib/billing/server";
import { chatHeaders, chatIdentity, ownedChat, smallJson } from "@/lib/mimo/chat-server";
import { canReviewMemory, type MemoryIdentity } from "@/lib/mimo/memory-server";
import { feedbackOutcomes, feedbackReasons } from "@/lib/mimo/memory-types";
import type { ChatMessage } from "@/lib/mimo/chat-types";

export const runtime = "nodejs";

const uuid = z.string().uuid();
const target = z.union([z.object({ chatId: uuid, messageId: uuid }).strict(), z.object({ draftId: uuid }).strict()]);
const feedback = z.object({ target, outcome: z.enum(feedbackOutcomes), reason: z.enum(feedbackReasons).nullable() }).strict();
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: chatHeaders });

export async function GET(request: Request) {
  let auth: MemoryIdentity;
  try { auth = await chatIdentity(request); } catch { return reply({ error: "Sign in to view Mimo feedback." }, 403); }
  const workspace = new URL(request.url).searchParams.get("scope") === "workspace";
  if (workspace && !canReviewMemory(auth.profile.role)) return reply({ error: "Workspace feedback is available to Admins and SHE Officers." }, 403);
  const { data, error } = await billingDb().rpc("mimo_feedback_summary", {
    tenant: auth.profile.organization_id, member: workspace ? null : auth.user.id,
  });
  return error ? reply({ error: "Could not load Mimo feedback." }, 503) : reply({ summary: data ?? [] });
}

export async function POST(request: Request) {
  let auth: MemoryIdentity;
  try { auth = await chatIdentity(request); } catch { return reply({ error: "Sign in to record Mimo feedback." }, 403); }
  let input: z.infer<typeof feedback>;
  try { input = feedback.parse(await smallJson(request, 4000)); } catch { return reply({ error: "Choose a valid feedback outcome." }, 400); }

  const item = input.target;
  let suggestion;
  if ("chatId" in item) {
    const chat = await ownedChat(auth, item.chatId).catch(() => null);
    const message = (chat?.messages as ChatMessage[] | undefined)?.find(message => message.id === item.messageId);
    if (chat?.temporary || message?.role !== "assistant" || message.status !== "complete") return reply({ error: "Choose a completed response in a saved chat." }, 403);
    suggestion = { suggestion_type: "chat", suggestion_id: item.messageId, chat_id: item.chatId };
  } else {
    const { data } = await auth.client.from("mimo_workflow_drafts").select("id,kind")
      .eq("id", item.draftId).eq("owner_id", auth.user.id).eq("organization_id", auth.profile.organization_id).maybeSingle();
    if (!data) return reply({ error: "This draft is unavailable." }, 404);
    suggestion = { suggestion_type: data.kind, suggestion_id: data.id, draft_id: data.id };
  }
  const { error } = await billingDb().from("mimo_suggestion_feedback").upsert({
    organization_id: auth.profile.organization_id, owner_id: auth.user.id, ...suggestion,
    outcome: input.outcome, reason: input.reason, updated_at: new Date().toISOString(),
  });
  return error ? reply({ error: "Could not save feedback." }, 503) : reply({ ok: true });
}
