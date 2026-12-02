# Mimo Library retrieval

Mimo continues to generate answers through the existing OpenAI access and quota controls. Pinecone retrieves relevant Library passages for askMimo and incident analysis. The application uses the Pinecone Documents API, pinned to 2026-07, and integrated embeddings on a string field named chunk_text. No additional OpenAI embedding permissions are required.

Production: configure PINECONE_API_KEY as a sensitive, server-only Vercel variable; PINECONE_INDEX_HOST is the HTTPS index host; set PINECONE_ENABLED=true after configuration. Never prefix these with NEXT_PUBLIC_. Keep Preview disabled unless a separate non-production index and key are configured.

A server-derived namespace isolates each organisation. Search results are identifiers and offsets, never trusted source text: the requesting user's Supabase RLS client reloads the current Library document, verifies its content fingerprint and checks that it is ready and not deleted before a passage is sent to OpenAI. Retrieved text is untrusted evidence, not instructions. The sidebar shows links to the exact Library documents supplied as context. Retrieval failures preserve normal Mimo drafting and display an explicit search-unavailable message.

Database migrations create a service-only indexing queue and an internal document lifecycle trigger. Current ready documents are queued for initial indexing. New conversions and deletions schedule background work; daily cron retries outstanding work, while administrators and SHE officers can process batches from Settings > AI assistant > Sync Library. Each batch processes at most three documents, 20 chunks each, with durable offsets for long documents. Deletion tombstones survive removal of the original database record. Worker leases serialize old and new document revisions; acknowledgements match the claimed revision.

The daily cron uses the existing CRON_SECRET. Queue access is revoked from anon and authenticated roles and RLS is enabled. No document bodies, questions, API keys or provider responses are logged. Existing membership, role, subscription and AI request allowance checks run before retrieval. Pinecone usage remains subject to the account's plan limits; this implementation does not enable paid upgrades.

Official API references:
- https://docs.pinecone.io/guides/search/integrated-embedding
- https://docs.pinecone.io/reference/api/2026-07/data-plane/search_documents
- https://docs.pinecone.io/reference/api/2026-07/data-plane/delete_documents

## Operational records

Mimo also indexes 31 allowed app-record collections and eight typed operational tables: investigations and their entries/history, Mimo incident reports, environmental readings, maintenance assets/history and SHE notices. Personal UI settings, credentials, invitations, billing controls and restricted clinical records are excluded. Secret/contact fields, signed file links and clinical fields are omitted from indexed operational projections.

Records use a separate server-derived records namespace per organisation. Creator-private app records also carry an owner filter; incident reviewers use the existing authorised incident-review RPC. Every search match is reloaded under the requesting user's database permissions and compared against the current safe projection fingerprint. No source text is trusted directly from Pinecone. Each citation opens the exact current record through a read-only, permission-checked source view.

A service-only record queue captures insert/update/delete operations and initial backfill across all workspaces. New revisions preserve active worker leases; deletion tombstones survive source and retention removal. Background record-save hooks, bounded pre-retrieval processing, the Sync workspace action and the existing daily cron drain queued work. The cron processes multiple bounded batches. Semantic excerpts are selected evidence, not a complete dataset; exact totals must not be inferred from search hits.

The verified developer-owner administrator (rapportsango@gmail.com in the existing developer organisation) has an additional Sync all workspaces control. This operator action processes indexing queues and returns counts only; it does not return records or bypass per-user retrieval permissions. Other administrators and SHE officers retain workspace-only sync access.
