create table public.mimo_memory_settings (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  primary key (organization_id, owner_id)
);

create table public.mimo_memories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete set null,
  scope text not null check (scope in ('personal', 'workspace')),
  kind text not null check (kind in ('preference', 'correction', 'convention')),
  status text not null check (status in ('pending', 'approved')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  enabled boolean not null default true,
  source_chat_id uuid references public.mimo_chats(id) on delete set null,
  source_message_id uuid,
  reviewed_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (
    (scope = 'personal' and kind in ('preference', 'correction') and status = 'approved')
    or (scope = 'workspace' and kind = 'convention' and source_chat_id is null and source_message_id is null)
  )
);

create unique index mimo_personal_memory_title on public.mimo_memories
  (organization_id, owner_id, lower(title)) where scope = 'personal';
create index mimo_memory_lookup on public.mimo_memories (organization_id, scope, status, updated_at desc);

create table public.mimo_suggestion_feedback (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  suggestion_type text not null check (suggestion_type in ('chat','risk','audit','contractor','drill')),
  suggestion_id uuid not null,
  chat_id uuid references public.mimo_chats(id) on delete cascade,
  draft_id uuid references public.mimo_workflow_drafts(id) on delete cascade,
  outcome text not null check (outcome in ('accepted','edited','rejected')),
  reason text check (reason in ('accuracy','missing_context','format','actionability','other')),
  updated_at timestamptz not null default now(),
  primary key (organization_id, owner_id, suggestion_type, suggestion_id),
  check (
    (suggestion_type = 'chat' and chat_id is not null and draft_id is null)
    or (suggestion_type <> 'chat' and chat_id is null and draft_id is not null and draft_id = suggestion_id)
  )
);

alter table public.mimo_memory_settings enable row level security;
alter table public.mimo_memories enable row level security;
alter table public.mimo_suggestion_feedback enable row level security;

-- The authenticated application routes resolve the active workspace and enforce ownership and review permissions.
revoke all on public.mimo_memory_settings, public.mimo_memories, public.mimo_suggestion_feedback from public, anon, authenticated;
grant select, insert, update, delete on public.mimo_memory_settings, public.mimo_memories, public.mimo_suggestion_feedback to service_role;

create function public.mimo_feedback_summary(tenant uuid, member uuid)
returns table (suggestion_type text, outcome text, reason text, total bigint)
language sql stable security invoker set search_path = ''
as $$
  select f.suggestion_type, f.outcome, f.reason, count(*)
  from public.mimo_suggestion_feedback f
  where f.organization_id = tenant and (member is null or f.owner_id = member)
  group by f.suggestion_type, f.outcome, f.reason;
$$;
revoke all on function public.mimo_feedback_summary(uuid, uuid) from public, anon, authenticated;
grant execute on function public.mimo_feedback_summary(uuid, uuid) to service_role;
