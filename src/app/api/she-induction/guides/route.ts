import { NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { authorizeOpenAiRequest, runOpenAiDraft } from "@/ai/openai-access";
import { AiDraftError } from "@/ai/draft-error";
import { billingDb } from "@/lib/billing/server";
import { convertDocument, DocumentConversionError } from "@/lib/documents/convert-server";
import { reportServerError } from "@/lib/monitoring/report-server-error";
export const runtime = "nodejs";
export const maxDuration = 120;
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Sign in to prepare an induction guide." }, { status: 401, headers });
  let auth;
  try { auth = await authorizeOpenAiRequest(token, false); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Custom guide access could not be verified." }, { status: 403, headers }); }
  if (!["admin", "she_officer"].includes(auth.profile.role)) return NextResponse.json({ error: "Only a SHE Officer or Admin may prepare custom guides." }, { status: 403, headers });
  let id: string, file: File, title: string;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 3_300_000) throw Error();
    const form = await request.formData(); id = String(form.get("id") ?? ""); title = String(form.get("title") ?? "").trim(); const upload = form.get("source");
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) || title.length < 1 || title.length > 200 || !(upload instanceof File) || upload.size < 1 || upload.size > 3 * 1024 * 1024 || upload.name.length > 255 || !/\.(pdf|docx|pptx|txt|md)$/i.test(upload.name)) throw Error();
    file = upload;
  } catch { return NextResponse.json({ error: "Choose a PDF, DOCX, PPTX, TXT or Markdown guide up to 3 MB and enter its title." }, { status: 400, headers }); }
  const admin = billingDb(), attempt = randomUUID();
  let claimed = false;
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const { data: claim, error: claimError } = await auth.client.rpc("prepare_she_induction_guide", { guide_id: id, title, filename: file.name, file_hash: createHash("sha256").update(bytes).digest("hex"), attempt });
    if (claimError) return NextResponse.json({ error: claimError.message }, { status: 409, headers });
    const { data: guide, error: readError } = await auth.client.from("she_induction_guides").select("*").eq("id", id).single();
    if (readError || !guide) throw new Error("Guide reservation unavailable");
    if (!claim) return NextResponse.json(guide, { headers });
    claimed = true;
    const { error: uploadError } = await admin.storage.from("she-induction-guides").upload(guide.source_path, bytes, { contentType: file.type || "application/octet-stream", upsert: true });
    if (uploadError) throw new DocumentConversionError("The source guide could not be stored. Retry the upload.");
    const extension = file.name.split(".").at(-1)!.toLowerCase();
    const source = await convertDocument(bytes, file.name, extension, token);
    if (source.markdown.trim().length < 100) throw new DocumentConversionError("Upload a source guide with at least 100 characters of readable induction content.");
    if (source.markdown.length > 64000 || Buffer.byteLength(source.markdown, "utf8") > 192000) throw new DocumentConversionError("The source contains too much text. Split it into a shorter induction guide (maximum 64,000 characters).");
    const generated = await runOpenAiDraft(token, "generateSheInductionGuide", { title, sourceText: source.markdown }) as { title: string; guideMarkdown: string; reviewNotes: string };
    const { data: saved, error } = await admin.from("she_induction_guides").update({ status: "draft", title: generated.title, content: generated.guideMarkdown, review_notes: [source.warning, generated.reviewNotes].filter(Boolean).join("\n\n"), updated_at: new Date().toISOString() }).eq("id", id).eq("generation_token", attempt).eq("status", "generating").select("*").single();
    if (error || !saved) throw new DocumentConversionError("The generated guide could not be saved. Refresh guides before retrying.");
    return NextResponse.json(saved, { headers });
  } catch (error) {
    if (claimed) await admin.from("she_induction_guides").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", id).eq("generation_token", attempt).eq("status", "generating");
    if (!(error instanceof AiDraftError) && !(error instanceof DocumentConversionError)) await reportServerError(error, "she_induction_guide", "unexpected_failure");
    return NextResponse.json({ error: error instanceof AiDraftError || error instanceof DocumentConversionError ? error.message : "The induction guide could not be prepared. Retry shortly using the same source file." }, { status: 422, headers });
  }
}
