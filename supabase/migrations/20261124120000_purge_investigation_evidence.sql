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
    delete from storage.objects object
      using public.incident_investigations investigation
      where object.bucket_id = 'investigation-evidence'
        and object.name like investigation.id::text || '/%'
        and investigation.organization_id::text = subscription_row.organization_id;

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
