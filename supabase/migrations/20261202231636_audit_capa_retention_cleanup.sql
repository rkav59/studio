-- Retention purges must remove CAPA children and private uploads before deleting their parent.
create function private.purge_audit_capa_children() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if current_setting('app.subscription_retention_purge',true) is distinct from 'true'
 or not exists(select 1 from public.organization_subscriptions s where s.organization_id=old.organization_id::text
   and s.status in ('cancelled','expired') and s.retain_until<=now() and s.purged_at is null) then
  raise exception 'CAPA records are retained until the authorised subscription retention purge.';
 end if;
 delete from storage.objects where bucket_id='audit-capa-evidence' and name like old.id::text||'/%';
 delete from public.audit_capa_evidence where capa_id=old.id;
 delete from public.audit_capa_history where capa_id=old.id;
 delete from public.audit_capa_actions where capa_id=old.id;
 return old;
end $$;
revoke all on function private.purge_audit_capa_children() from public,anon,authenticated;
create trigger capa_retention_cleanup before delete on public.audit_capas for each row execute function private.purge_audit_capa_children();
