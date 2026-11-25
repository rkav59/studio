# SHEiQpro document processor

This private companion service converts uploaded documents to Markdown with Microsoft MarkItDown and runs Tesseract OCR when scanned PDFs or images have little extractable text. The Next.js application authenticates users with Supabase, then calls this service using a server-only shared token.

## Local run

Use Python 3.12 and install Tesseract OCR, then run:

    pip install -r requirements.txt
    export PROCESSOR_SHARED_TOKEN='a-long-random-secret'
    uvicorn main:app --host 127.0.0.1 --port 8080

Set DOCUMENT_PROCESSOR_URL and DOCUMENT_PROCESSOR_SHARED_TOKEN in the Next.js server environment to the service URL and the same token. The browser never receives the processor token.

## Cloud Run deployment

Build and deploy the directory as a Cloud Run service. Use a randomly generated token stored as a Secret Manager secret named document-processor-token, set the container environment variable PROCESSOR_SHARED_TOKEN from that secret, set a request timeout of at least 60 seconds, and cap the instance memory and CPU to suitable limits. The service must use HTTPS. Cloud Run may allow unauthenticated platform requests because the application enforces the separate high-entropy bearer secret; keep that secret private, rotate it if exposed, and restrict the service's ingress where practical.

Set these server-only variables on the Next.js deployment:

- DOCUMENT_PROCESSOR_URL: the HTTPS base URL of the Cloud Run service.
- DOCUMENT_PROCESSOR_SHARED_TOKEN: the same secret value used by the processor.

Only authenticated SHEiQpro users can reach the Next.js conversion route. Each upload is limited to 10 MB. The service disables MarkItDown plugins and accepts only an explicit list of document and image extensions. OCR is limited to the first six pages of a scanned PDF; large documents may need to be split.

## Data handling

The service processes file bytes in memory and does not save original files or extracted Markdown to persistent storage. Cloud Run request logs should not include file content. Converted Markdown is returned to the signed-in user for copying or download. Treat extracted text as confidential SHE information and follow the organization's document-handling requirements.
