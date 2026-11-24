-- Proposal billing rollout for SHEiQpro.
-- Billing enforcement stays disabled until Dodo products/keys and this migration are configured.
alter table public.organization_subscriptions
  add column if not exists billing_interval text not null default 'monthly',
  add column if not exists seat_count integer not null default 1,
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists cancelled_at timestamptz,
  add column if not exists retain_until timestamptz,
  add column if not exists purged_at timestamptz,
  add column if not exists trial_reminder_7d_sent_at timestamptz,
  add column if not exists trial_reminder_1d_sent_at timestamptz,
  add column if not exists trial_ended_notice_sent_at timestamptz;

alter table public.organization_subscriptions
  drop constraint if exists valid_billing_status;
alter table public.organization_subscriptions
  add constraint valid_billing_status check (
    status in ('active','on_hold','pending','failed','cancelled','expired','past_due','paused')
  );
alter table public.organization_subscriptions
  add constraint valid_billing_interval check (billing_interval in ('monthly','annual')),
  add constraint valid_subscription_seat_count check (seat_count > 0);

create table if not exists public.subscription_trial_claims (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  organization_id text not null,
  claimed_at timestamptz not null default now(),
  subscription_id text unique
);
create unique index if not exists subscription_trial_claims_user_unique
  on public.subscription_trial_claims(user_id);
create unique index if not exists subscription_trial_claims_organization_unique
  on public.subscription_trial_claims(organization_id);
create index if not exists subscription_trial_claims_claimed_at_idx
  on public.subscription_trial_claims(claimed_at);

alter table public.subscription_trial_claims enable row level security;
revoke all on public.subscription_trial_claims from anon, authenticated;
-- Service-role access only. Claims are deliberately retained after cancellation to prevent repeat trials.

create table if not exists public.subscription_billing_control (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.subscription_billing_control (id, enabled)
values (true, false)
on conflict (id) do nothing;
alter table public.subscription_billing_control enable row level security;
revoke all on public.subscription_billing_control from anon, authenticated;

create or replace function public.enforce_subscription_record_writes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_org text;
  enforcement_enabled boolean;
  subscription_status text;
  subscription_end timestamptz;
  retention_end timestamptz;
begin
  if current_setting('app.subscription_retention_purge', true) = 'true' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  select enabled into enforcement_enabled
  from public.subscription_billing_control where id = true;

  if coalesce(enforcement_enabled, false) = false then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  target_org := case when tg_op = 'DELETE' then old.organization_id::text else new.organization_id::text end;
  if target_org = '8c393d9b-dc40-4d29-ac89-125854d5e95f' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  select status, current_period_end, retain_until
    into subscription_status, subscription_end, retention_end
  from public.organization_subscriptions
  where organization_id = target_org;

  if subscription_status in ('active','on_hold')
     and (subscription_end is null or subscription_end > now()) then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  -- A cancelled workspace remains writable through the end of its already-paid period.
  if subscription_status = 'cancelled'
     and subscription_end is not null and subscription_end > now() then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  -- During the 90-day retention window data remains readable/exportable, but not mutable.
  if retention_end is not null and retention_end > now() then
    raise exception 'This workspace is read-only after subscription cancellation.'
      using errcode = '42501';
  end if;

  raise exception 'An active SHEiQpro subscription is required to change workspace data.'
    using errcode = '42501';
end;
$$;

drop trigger if exists subscription_write_guard on public.app_records;
create trigger subscription_write_guard
before insert or update or delete on public.app_records
for each row execute function public.enforce_subscription_record_writes();

create or replace function public.purge_expired_subscription_data()
returns integer
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  subscription_row record;
  removed_count integer := 0;
  rows_deleted integer := 0;
begin
  perform set_config('app.subscription_retention_purge', 'true', true);
  for subscription_row in
    select organization_id
    from public.organization_subscriptions
    where status in ('cancelled','expired')
      and retain_until is not null
      and retain_until <= now()
      and purged_at is null
  loop
    delete from public.app_records
      where organization_id::text = subscription_row.organization_id;
    get diagnostics rows_deleted = row_count;
    removed_count := removed_count + rows_deleted;

    delete from storage.objects
      where bucket_id = 'contractor-documents'
        and name like any (
          array(
            select 'contractor_documents/' || profile.id::text || '/%'
            from public.profiles profile
            where profile.organization_id::text = subscription_row.organization_id
          )
        );

    update public.organization_subscriptions
      set purged_at = now(), updated_at = now()
      where organization_id = subscription_row.organization_id;
  end loop;
  return removed_count;
end;
$$;

-- Schedule public.purge_expired_subscription_data() daily with Supabase Cron after reviewing
-- the active project’s backup retention settings. Supabase backups may persist for up to 30
-- additional days after application-level deletion.


-- Protect private contractor-document uploads from writes after access expires.
-- The file storage RLS remains responsible for ownership and read access.
create or replace function public.enforce_subscription_storage_writes()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  enforcement_enabled boolean;
  owner_user text;
  target_org text;
  subscription_status text;
  subscription_end timestamptz;
  retention_end timestamptz;
  subscription_plan text;
  current_file_bytes bigint := 0;
  new_file_bytes bigint := 0;
begin
  if coalesce(tg_op = 'DELETE' and old.bucket_id = 'contractor-documents', false) = false
     and coalesce(new.bucket_id = 'contractor-documents', false) = false then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  -- The scheduled purge uses the service-role JWT and may remove retained files.
  if current_setting('app.subscription_retention_purge', true) = 'true' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  select enabled into enforcement_enabled
    from public.subscription_billing_control where id = true;
  if coalesce(enforcement_enabled, false) = false then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  owner_user := case when tg_op = 'DELETE' then old.owner_id::text else new.owner_id::text end;
  select organization_id::text into target_org
    from public.profiles where id::text = owner_user and active = true;
  if target_org = '8c393d9b-dc40-4d29-ac89-125854d5e95f' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  select status, current_period_end, retain_until, plan_id
    into subscription_status, subscription_end, retention_end, subscription_plan
    from public.organization_subscriptions where organization_id = target_org;

  if (subscription_status in ('active','on_hold') and (subscription_end is null or subscription_end > now()))
     or (subscription_status = 'cancelled' and subscription_end is not null and subscription_end > now()) then
    if subscription_plan = 'individual_starter' and tg_op <> 'DELETE' then
      select coalesce(sum(
        case when (metadata->>'size') ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end
      ), 0)
      into current_file_bytes
      from storage.objects
      where bucket_id = 'contractor-documents'
        and owner_id::text = owner_user
        and (tg_op <> 'UPDATE' or id <> old.id);

      new_file_bytes := case
        when (new.metadata->>'size') ~ '^[0-9]+$' then (new.metadata->>'size')::bigint
        else 0 end;
      if current_file_bytes + new_file_bytes > 250 * 1024 * 1024 then
        raise exception 'The Starter plan includes 250 MB of document storage per seat.'
          using errcode = '54000';
      end if;
    end if;
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if retention_end is not null and retention_end > now() then
    raise exception 'Workspace files are read-only after subscription cancellation.'
      using errcode = '42501';
  end if;
  raise exception 'An active SHEiQpro subscription is required to change workspace files.'
    using errcode = '42501';
end;
$$;

drop trigger if exists subscription_storage_write_guard on storage.objects;
create trigger subscription_storage_write_guard
before insert or update or delete on storage.objects
for each row execute function public.enforce_subscription_storage_writes();

revoke execute on function public.purge_expired_subscription_data() from public, anon, authenticated;
grant execute on function public.purge_expired_subscription_data() to service_role;
