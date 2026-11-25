import { NextResponse } from "next/server";
import { verifiedClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  "pdf", "docx", "doc", "pptx", "ppt", "xlsx", "xls", "csv", "txt",
  "html", "htm", "md", "png", "jpg", "jpeg", "tif", "tiff", "bmp",
]);

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return NextResponse.json({ error: "Sign in to process a document." }, { status: 401 });
  }

  try {
    await verifiedClient(accessToken);
  } catch {
    return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  }

  const processorUrl = process.env.DOCUMENT_PROCESSOR_URL;
  const processorToken = process.env.DOCUMENT_PROCESSOR_SHARED_TOKEN;
  if (!processorUrl || !processorToken) {
    return NextResponse.json(
      { error: "Document processing is not configured yet." },
      { status: 503 },
    );
  }

  const lengthHeader = request.headers.get("content-length");
  if (!lengthHeader || !/^\\d+$/.test(lengthHeader)) {
    return NextResponse.json(
      { error: "The upload size could not be verified. Please retry the upload." },
      { status: 411 },
    );
  }
  const contentLength = Number(lengthHeader);
  if (contentLength > MAX_FILE_BYTES + 256 * 1024) {
    return NextResponse.json({ error: "Documents must be 10 MB or smaller." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a document to process." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a document to process." }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "Documents must be 10 MB or smaller." }, { status: 413 });
  }
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return NextResponse.json({ error: "This file type is not supported." }, { status: 415 });
  }

  const upstreamForm = new FormData();
  upstreamForm.append("file", file, file.name);
  try {
    const response = await fetch(new URL("/convert", processorUrl), {
      method: "POST",
      headers: { Authorization: "Bearer " + processorToken },
      body: upstreamForm,
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail =
        typeof payload.detail === "string"
          ? payload.detail
          : "The document could not be processed.";
      return NextResponse.json({ error: detail }, { status: response.status });
    }
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "The document processor is unavailable. Try again shortly." },
      { status: 503 },
    );
  }
}
