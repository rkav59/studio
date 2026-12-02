import type { init } from '@sentry/nextjs';

type Options = NonNullable<Parameters<typeof init>[0]>;
type ErrorEvent = Parameters<NonNullable<Options['beforeSend']>>[0];
const features = new Set(['document_conversion', 'ai_draft', 'library_deletion']);
const reasons = new Set(['unexpected_failure', 'provider_failure', 'source_download', 'markdown_save', 'source_cleanup']);
const errorTypes = new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','URIError','AggregateError','AiDraftError','DocumentConversionError']);
function safeFilename(filename?: string) {
  if (!filename || /^(data|blob):/i.test(filename)) return undefined;
  const clean = filename.split(/[?#]/)[0];
  return /(?:\.next\/|_next\/|webpack|node_modules\/|src\/|sentry|node:)/.test(clean) ? clean : '[redacted]';
}
function safeRoute(value?: string) {
  if (!value) return undefined;
  try {
    const path = new URL(value, 'https://sheiqpro.com').pathname;
    const moduleName = path.split('/')[1];
    const modules = ['dashboard','workspace','document-ai','library','risk-management','sheq-audit','she-meetings','contractor-safety','ppe-management','training-competence','health-monitoring','environmental-monitoring','maintenance','she-notifications','records','settings','billing','api','auth','sign-in','sign-up','forgot-password','reset-password'];
    return modules.includes(moduleName) ? '/'+moduleName+(path.split('/').filter(Boolean).length>1?'/[redacted]':'') : '/[redacted]';
  } catch { return undefined; }
}
/** Allowlist outgoing error metadata. Never forward arbitrary error messages, request bodies or scope data. */
export function sanitiseErrorEvent(event: ErrorEvent): ErrorEvent {
  const tags:Record<string,string>={};
  if(typeof event.tags?.feature==='string'&&features.has(event.tags.feature))tags.feature=event.tags.feature;
  if(typeof event.tags?.reason==='string'&&reasons.has(event.tags.reason))tags.reason=event.tags.reason;
  return {
    type:undefined,event_id:event.event_id,timestamp:event.timestamp,platform:event.platform,
    level:event.level,release:event.release,environment:event.environment,dist:event.dist,sdk:event.sdk,
    message:event.message ? 'SHEiQpro application diagnostic (message omitted for privacy)' : undefined,
    transaction:safeRoute(event.transaction),
    request:event.request ? {url:safeRoute(event.request.url),method:/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(event.request.method??'')?event.request.method:undefined} : undefined,
    tags,
    exception:event.exception ? {values:event.exception.values?.map(exception=>({
      type:errorTypes.has(exception.type??'')?exception.type:'ApplicationError',
      value:'Application error (message omitted for privacy)',
      mechanism:exception.mechanism ? {type:exception.mechanism.type,handled:exception.mechanism.handled} : undefined,
      stacktrace:exception.stacktrace ? {frames:exception.stacktrace.frames?.map(frame=>({
        filename:safeFilename(frame.filename),
        function:frame.function&&/^[\w.$<>\[\] -]{1,160}$/.test(frame.function)?frame.function:undefined,
        lineno:frame.lineno,colno:frame.colno,in_app:frame.in_app,
      }))} : undefined,
    }))} : undefined,
  };
}
export const sentryOptions = {
  dsn:process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled:Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN)&&process.env.NODE_ENV==='production',
  environment:process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT??'development',
  dataCollection:{
    userInfo:false,cookies:false,httpHeaders:false,httpBodies:[],urlQueryParams:false,
    graphQL:{document:false,variables:false},genAI:{inputs:false,outputs:false},mcp:{inputs:false,outputs:false},
    databaseQueryData:false,queues:false,stackFrameVariables:false,frameContextLines:0,
  },
  tracePropagationTargets:[],replaysSessionSampleRate:0,replaysOnErrorSampleRate:0,
  maxBreadcrumbs:0,sendClientReports:false,
  beforeSendLog:()=>null,
  beforeSendMetric:()=>null,
  beforeSend:sanitiseErrorEvent,
  beforeSendTransaction:()=>null,
  integrations:defaults=>defaults.filter(integration=>!/(?:Breadcrumbs|Console|HttpContext|RequestData|ContextLines|LocalVariables|Session|Replay|Profil)/i.test(integration.name)),
} satisfies Options;
