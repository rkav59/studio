-- Search only rows visible to the signed-in user through existing RLS policies.
create function public.search_workspace(search_term text)
returns table(id text, category text, title text, details text)
language sql stable security invoker set search_path = '' as $$
  with term as (
    select lower(btrim(search_term)) as value
    where length(btrim(search_term)) between 2 and 100
  ), matches as (
    select r.id, r.collection as category,
      coalesce(nullif(r.data->>'title',''), nullif(r.data->>'name',''),
        nullif(r.data->>'incidentTitle',''), nullif(r.data->>'description',''),
        nullif(r.data->>'assetName',''), nullif(r.data->>'jobCardNumber',''),
        nullif(r.data->>'itemName',''), r.id) as title,
      coalesce(nullif(r.data->>'status',''), r.id) as details,
      r.updated_at
    from public.app_records r cross join term t
    where r.organization_id = (select public.current_organization())
      and (position(t.value in lower(r.collection)) > 0 or position(t.value in lower(r.data::text)) > 0)
    union all
    select a.id::text, 'maintenance_assets', a.name, a.asset_tag || ' · ' || a.location, a.next_service_on::timestamptz
    from public.maintenance_assets a cross join term t
    where position(t.value in lower(a.name || ' ' || a.asset_tag || ' ' || a.category || ' ' || a.location || ' ' || a.notes)) > 0
    union all
    select e.id::text, 'environmental_readings', e.parameter, e.site || ' · ' || e.monitoring_point, e.updated_at
    from public.environmental_readings e cross join term t
    where position(t.value in lower(e.parameter || ' ' || e.site || ' ' || e.monitoring_point || ' ' || e.category || ' ' || e.notes)) > 0
  )
  select m.id, m.category, left(m.title, 160), left(m.details, 120)
  from matches m
  order by m.updated_at desc nulls last, m.id
  limit 50
$$;
revoke all on function public.search_workspace(text) from public, anon;
grant execute on function public.search_workspace(text) to authenticated;
