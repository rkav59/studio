# Sentry error reporting

SHEiQpro reports browser, React render, Node.js and Edge runtime errors to the `sheiqpro/sheiqpro` Sentry project. Critical handled AI and document-conversion failures report through a server-only helper, without changing the user-facing error response.

Vercel provides NEXT_PUBLIC_SENTRY_DSN and NEXT_PUBLIC_SENTRY_ENVIRONMENT for production and preview. The DSN permits event ingestion, not account or event reads. Monitoring is disabled in local development without configuration. The shared beforeSend function uses an allowlist: event IDs, timestamps, severity, release, SDK version, normalised route, fixed diagnostic tags, exception type and code stack locations. Arbitrary error messages, query strings, record identifiers, request/response bodies, cookies, auth headers, user identities, AI content, database values, breadcrumbs, local variables, source context and custom scope data are omitted.

Session Replay, tracing, profiling and log collection are not enabled. No test-error endpoint or public debug page is installed. The server flush is bounded and failures in Sentry do not block the app's normal error response.

Source-map uploads are enabled only when SENTRY_AUTH_TOKEN is configured as a server-only build secret. No management token is required for error ingestion; no Sentry management credentials are committed or exposed to browsers. Public client source-map generation is disabled when no upload token is configured.
