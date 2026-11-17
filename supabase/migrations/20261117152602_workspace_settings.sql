create table public.user_preferences (
 user_id uuid not null references public.profiles(id) on delete cascade,
 organization_id uuid not null references public.organizations(id),
 preferences jsonb not null default '{}'::jsonb,
 primary key(user_id,organization_id),
 constraint preferences_object check(jsonb_typeof(preferences)='object' and octet_length(preferences::text)<=8192)
);
alter table public.user_preferences enable row level security;
create policy preferences_read on public.user_preferences for select to authenticated
 using(user_id=(select auth.uid()) and organization_id=(select public.current_organization()));
create policy preferences_insert on public.user_preferences for insert to authenticated
 with check(user_id=(select auth.uid()) and organization_id=(select public.current_organization()));
create policy preferences_update on public.user_preferences for update to authenticated
 using(user_id=(select auth.uid()) and organization_id=(select public.current_organization()))
 with check(user_id=(select auth.uid()) and organization_id=(select public.current_organization()));
revoke all on public.user_preferences from anon, authenticated;
grant select on public.user_preferences to authenticated;
grant insert(user_id,organization_id,preferences),update(user_id,organization_id,preferences) on public.user_preferences to authenticated;
alter table public.organizations add column tagline text not null default '' check(length(tagline)<=160);
alter table public.organizations add column logo_data_uri text not null default ''
 check(length(logo_data_uri)<=280000 and (logo_data_uri='' or logo_data_uri ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$'));
create policy branding_update on public.organizations for update to authenticated
 using(id=(select public.current_organization()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='admin'))
 with check(id=(select public.current_organization()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role='admin') and length(btrim(name)) between 1 and 140);
grant update(name,tagline,logo_data_uri) on public.organizations to authenticated;
