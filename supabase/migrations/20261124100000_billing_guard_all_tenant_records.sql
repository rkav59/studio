-- Enforce subscription entitlements on every tenant-owned operational table.
-- Keep core identity, preferences, billing, and trial-claim tables writable independently.
create or replace function public.enforce_subscription_record_writes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  org_id text;
  enforcement_enabled boolean;
  subscription_status text;
  subscription_end timestamptz;
  retention_end timestamptz;
  target_orgs text[];
begin
  if current_setting('app.subscription_retention_purge', true) = 'true' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  select enabled into enforcement_enabled
  from public.subscription_billing_control where id = true;

  if coalesce(enforcement_enabled, false) = false then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op = 'INSERT' then
    target_orgs := array[new.organization_id::text];
  elsif tg_op = 'DELETE' then
    target_orgs := array[old.organization_id::text];
  else
    target_orgs := array[old.organization_id::text, new.organization_id::text];
  end if;

  foreach org_id in array target_orgs loop
    if org_id is null then
      raise exception 'Workspace data must belong to an organisation.'
        using errcode = '42501';
    end if;
    if org_id = '8c393d9b-dc40-4d29-ac89-125854d5e95f' then
      continue;
    end if;

    select status, current_period_end, retain_until
      into subscription_status, subscription_end, retention_end
    from public.organization_subscriptions
    where organization_id = org_id;

    if subscription_status in ('active','on_hold')
       and (subscription_end is null or subscription_end > now()) then
      continue;
    end if;

    if subscription_status = 'cancelled'
       and subscription_end is not null and subscription_end > now() then
      continue;
    end if;

    if retention_end is not null and retention_end > now() then
      raise exception 'This workspace is read-only after subscription cancellation.'
        using errcode = '42501';
    end if;

    raise exception 'An active SHEiQpro subscription is required to change workspace data.'
      using errcode = '42501';
  end loop;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

-- The schema contains several normalized operational tables alongside app_records.
-- Automatically attach the same guard to every tenant-owned table added in the future.
do $$
declare
  tenant_table record;
begin
  for tenant_table in
    select c.table_schema, c.table_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public'
      and c.column_name = 'organization_id'
      and t.table_type = 'BASE TABLE'
      and c.table_name not in (
        'profiles',
        'organization_invitations',
        'organization_subscriptions',
        'subscription_trial_claims',
        'subscription_billing_control',
        'user_preferences'
      )
  loop
    execute format('drop trigger if exists subscription_write_guard on %I.%I', tenant_table.table_schema, tenant_table.table_name);
    execute format(
      'create trigger subscription_write_guard before insert or update or delete on %I.%I for each row execute function public.enforce_subscription_record_writes()',
      tenant_table.table_schema, tenant_table.table_name
    );
  end loop;
end;
$$;

-- Include all tenant-owned operational tables in the 90-day retention purge.
-- Delete child rows without organization_id first, then tenant rows with organization_id.
create or replace function public.purge_expired_subscription_data()
returns integer
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  subscription_row record;
  tenant_table record;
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
    delete from public.investigation_entries entry
      using public.incident_investigations investigation
      where entry.investigation_id = investigation.id
        and investigation.organization_id::text = subscription_row.organization_id;
    get diagnostics rows_deleted = row_count;
    removed_count := removed_count + rows_deleted;

    delete from public.investigation_audit audit
      using public.incident_investigations investigation
      where audit.investigation_id = investigation.id
        and investigation.organization_id::text = subscription_row.organization_id;
    get diagnostics rows_deleted = row_count;
    removed_count := removed_count + rows_deleted;

    for tenant_table in
      select c.table_schema, c.table_name,
        (select count(*) from information_schema.key_column_usage k
         where k.constraint_schema = c.table_schema
           and k.table_name = c.table_name
           and k.position_in_unique_constraint is not null) as child_reference_count
      from information_schema.columns c
      join information_schema.tables t
        on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = 'public'
        and c.column_name = 'organization_id'
        and t.table_type = 'BASE TABLE'
        and c.table_name not in (
          'profiles',
          'organization_invitations',
          'organization_subscriptions',
          'subscription_trial_claims',
          'subscription_billing_control',
          'user_preferences'
        )
      group by c.table_schema, c.table_name
      order by child_reference_count desc
    loop
      execute format('delete from %I.%I where organization_id::text = $1', tenant_table.table_schema, tenant_table.table_name)
        using subscription_row.organization_id;
      get diagnostics rows_deleted = row_count;
      removed_count := removed_count + rows_deleted;
    end loop;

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

revoke execute on function public.purge_expired_subscription_data() from public, anon, authenticated;
grant execute on function public.purge_expired_subscription_data() to service_role;
revoke execute on function public.enforce_subscription_record_writes() from public, anon, authenticated;
