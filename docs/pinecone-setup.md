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
