import 'server-only';
import * as Sentry from '@sentry/nextjs';
/** Attach only fixed feature/reason tags. The shared beforeSend removes messages and private context. */
export async function reportServerError(error:unknown,feature:'document_conversion'|'ai_draft'|'library_deletion'|'she_induction_guide',reason:'unexpected_failure'|'provider_failure'|'source_download'|'markdown_save'|'source_cleanup'){
  try { Sentry.captureException(error,{tags:{feature,reason}});await Sentry.flush(1500); }
  catch { /* Monitoring must never prevent the API from returning its existing response. */ }
}
