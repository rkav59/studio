create table public.billing_plan_change_requests (
  id uuid primary key,
  organization_id text not null references public.organization_subscriptions(organization_id),
  subscription_id text not null,
  product_id text not null,
  quantity integer not null check (quantity > 0),
  state text not null default 'processing' check (state in ('processing','completed','failed')),
  created_at timestamptz not null default now()
);
create unique index billing_plan_change_one_pending on public.billing_plan_change_requests(subscription_id) where state = 'processing';
alter table public.billing_plan_change_requests enable row level security;
revoke all on public.billing_plan_change_requests from public, anon, authenticated;
grant select, insert, update on public.billing_plan_change_requests to service_role;
