-- Persist successful Dodo webhook IDs so retries do not reapply subscription updates.
create table if not exists public.billing_webhook_events (
  webhook_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);
alter table public.billing_webhook_events enable row level security;
revoke all on public.billing_webhook_events from public, anon, authenticated;
