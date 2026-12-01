# Saved document conversion

Document AI uploads originals directly to the private `ai-source-documents` bucket. This avoids routing a 10 MB upload through Vercel's function request-body limit. The small conversion request carries a document ID; the server verifies the user's Supabase token, loads that user's metadata and original under RLS, converts, then saves Markdown in `converted_documents`.

Both the document rows and source objects are scoped to the owner and current active organisation. There are no public links or service-role storage bypasses. Document AI lists conversion status and supports retries. The shared AI field upload component includes a saved-document picker, so each field can extract relevant facts without reuploading the original.

XLSX, DOCX, PPTX, CSV, Markdown, HTML and text convert within the app. XLSX conversion preserves all non-empty rows with original row numbers and worksheet headings; formulas are never executed. Missing cached formula results and unsupported document objects produce warnings. Office archives and expanded output have bounded sizes. Inputs that exceed limits fail explicitly instead of silently truncating.

PDF and PNG/JPEG conversion use the existing metered OpenAI access layer, including its permission, subscription and usage controls. The UI identifies AI transcription and requires checking source numbers and tables. The optional MarkItDown/OCR processor remains available when DOCUMENT_PROCESSOR_URL and DOCUMENT_PROCESSOR_SHARED_TOKEN are configured, but ordinary conversion no longer requires that service.

Source limit: 10 MB. Saved Markdown limit: 2 MB. AI field extraction limit: 192 KB of Markdown; oversized sources require a smaller document. Existing AI outputs require user review before replacing a field and do not save business records automatically.
