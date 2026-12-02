# Organisation Library
The Library at /library stores originals in the private ai-source-documents bucket and prepares text in the background for AI field extraction. Existing /document-ai links redirect to Library. No conversion step or Markdown controls are shown in the Library UI.

All active members can read and upload documents in their current organisation. Category selection is required by the UI; legacy documents start in Other. Original downloads use short-lived signed URLs. The shared Library picker filters by category and only offers ready documents for extraction.

Only admins and SHE officers may delete Library items or review deletion requests. Other members submit a reason and track their own requests. Managers see all requests in their organisation, with pending counts in the notification centre. Database RPCs validate live membership and role, lock documents and requests, and record the reviewer and decision. Approval removes the item and clears extracted content; the checked server endpoint removes the original object. Clients cannot delete rows or original files.

Reads remain tenant-scoped under RLS. OAuth connector tokens cannot access Library rows. Content/state updates run on the server; uploaders may mark their own pending uploads as failed. Conversion updates require a non-deleted document and the claimed revision, preventing an in-flight conversion from reversing deletion.

XLSX, DOCX, PPTX, CSV, Markdown, HTML and text preparation run within the app. PDF and image transcription retain existing AI permission, subscription and usage controls. If preparation is unavailable, the original remains saved and downloadable.

Source limit: 10 MB. Prepared text limit: 2 MB. AI field extraction limit: 192 KB of text. Users review extracted information before replacing form fields.
