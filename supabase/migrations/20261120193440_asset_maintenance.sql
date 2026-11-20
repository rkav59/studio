create table public.maintenance_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_organization() references public.organizations(id),
  asset_tag text not null check (length(btrim(asset_tag)) between 1 and 60),
  name text not null check (length(btrim(name)) between 1 and 160),
  category text not null check (length(btrim(category)) between 1 and 100),
  location text not null check (length(btrim(location)) between 1 and 160),
  serial_number text not null default '' check (length(serial_number) <= 120),
  status text not null default 'in_service' check (status in ('in_service','out_of_service','retired')),
  next_service_on date,
  notes text not null default '' check (length(notes) <= 4000),
  version integer not null default 1,
  unique(id, organization_id)
);

create unique index maintenance_asset_tag on public.maintenance_assets(organization_id, lower(btrim(asset_tag)));

-- Only these fields from an owner-scoped Job Card are shared with the asset register.
create table public.maintenance_work_history (
  job_card_id text primary key,
  asset_id uuid not null,
  organization_id uuid not null,
  card_owner_id uuid not null,
  card_number text not null check (length(btrim(card_number)) between 1 and 50),
  kind text not null check (kind in ('preventive','corrective','inspection')),
  status text not null check (status in ('Draft','Issued','In Progress','Completed','Cancelled')),
  work_at timestamptz not null check (isfinite(work_at)),
  removed_at timestamptz,
  foreign key(asset_id, organization_id) references public.maintenance_assets(id, organization_id)
);
create index maintenance_work_by_asset on public.maintenance_work_history(organization_id,asset_id,work_at desc,job_card_id);

alter table public.maintenance_assets enable row level security;
alter table public.maintenance_work_history enable row level security;
revoke all on public.maintenance_assets, public.maintenance_work_history from public, anon, authenticated;
grant select on public.maintenance_assets, public.maintenance_work_history to authenticated;
grant insert (asset_tag,name,category,location,serial_number,status,next_service_on,notes) on public.maintenance_assets to authenticated;
grant update (asset_tag,name,category,location,serial_number,status,next_service_on,notes) on public.maintenance_assets to authenticated;

create policy maintenance_assets_read on public.maintenance_assets for select to authenticated
  using (organization_id = (select public.current_organization()));
create policy maintenance_work_read on public.maintenance_work_history for select to authenticated
  using (organization_id = (select public.current_organization()));
create policy maintenance_asset_add on public.maintenance_assets for insert to authenticated
  with check (organization_id = (select public.current_organization()) and (select public.can_write_collection('jobCards')));
create policy maintenance_asset_edit on public.maintenance_assets for update to authenticated
  using (organization_id = (select public.current_organization()) and (select public.can_write_collection('jobCards')))
  with check (organization_id = (select public.current_organization()));

create function public.version_maintenance_asset() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end
$$;
revoke all on function public.version_maintenance_asset() from public, anon, authenticated;
create trigger maintenance_asset_version before update on public.maintenance_assets
  for each row execute function public.version_maintenance_asset();

create schema if not exists private;
create function private.sync_maintenance_job_card() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target text;
  previous_target text;
  asset_status text;
  work_kind text;
begin
  if tg_op = 'DELETE' then
    update public.maintenance_work_history set removed_at = now()
      where job_card_id = old.id and organization_id = old.organization_id and removed_at is null;
    return old;
  end if;
  target := nullif(new.data->>'assetId','');
  work_kind := nullif(new.data->>'maintenanceType','');
  if tg_op = 'UPDATE' then
    previous_target := nullif(old.data->>'assetId','');
    if previous_target is not null and old.data->>'status' = 'Completed' and target is distinct from previous_target then
      raise exception 'A completed maintenance Job Card must retain its asset.';
    end if;
  end if;
  if target is null then
    if work_kind is not null then raise exception 'Select an asset for maintenance work.'; end if;
    delete from public.maintenance_work_history where job_card_id = new.id and organization_id = new.organization_id and removed_at is null;
    return new;
  end if;
  if target !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then raise exception 'Asset unavailable.'; end if;
  select status into asset_status from public.maintenance_assets
    where id = target::uuid and organization_id = new.organization_id for share;
  if not found or (asset_status = 'retired' and target is distinct from previous_target) then
    raise exception 'Asset unavailable.' using errcode = '42501';
  end if;
  if work_kind is null or work_kind not in ('preventive','corrective','inspection') then
    raise exception 'Select a maintenance type for this Job Card.';
  end if;
  insert into public.maintenance_work_history(job_card_id,asset_id,organization_id,card_owner_id,card_number,kind,status,work_at)
  values(new.id,target::uuid,new.organization_id,new.owner_id,new.data->>'jobCardNumber',work_kind,
    new.data->>'status',(public.record_value(new.data->'workDate') #>> '{}')::timestamptz)
  on conflict (job_card_id) do update set
    asset_id=excluded.asset_id, card_number=excluded.card_number, kind=excluded.kind, status=excluded.status,
    work_at=excluded.work_at, removed_at=null
  where public.maintenance_work_history.organization_id=excluded.organization_id
    and public.maintenance_work_history.card_owner_id=excluded.card_owner_id
    and public.maintenance_work_history.removed_at is null;
  if not found then raise exception 'Job Card identifier unavailable.'; end if;
  return new;
end
$$;
revoke all on function private.sync_maintenance_job_card() from public, anon, authenticated;
create trigger maintenance_job_card_write after insert or update of data on public.app_records
  for each row when (new.collection = 'jobCards') execute function private.sync_maintenance_job_card();
create trigger maintenance_job_card_delete after delete on public.app_records
  for each row when (old.collection = 'jobCards') execute function private.sync_maintenance_job_card();
