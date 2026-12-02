create function ai_private.queue_mimo_operational_record() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP<>'INSERT' then perform ai_private.queue_mimo_record_row(TG_TABLE_NAME,to_jsonb(OLD)); end if;
 if TG_OP<>'DELETE' then perform ai_private.queue_mimo_record_row(TG_TABLE_NAME,to_jsonb(NEW)); end if;
 if TG_OP='DELETE' then return OLD; else return NEW; end if;
end $$;
revoke all on function ai_private.queue_mimo_operational_record() from public,anon,authenticated;
do $$
declare source text; item jsonb;
begin
 foreach source in array array['app_records','environmental_readings','maintenance_assets','maintenance_work_history','incident_investigations','investigation_entries','investigation_audit','mimo_incident_reports','she_notices'] loop
  execute format('create trigger queue_mimo_operational_record after insert or update or delete on public.%I for each row execute function ai_private.queue_mimo_operational_record()',source);
  for item in execute format('select to_jsonb(r) from public.%I r',source) loop
   perform ai_private.queue_mimo_record_row(source,item);
  end loop;
 end loop;
end $$;
