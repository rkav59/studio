-- Keep an unfinished checkout distinct from a consumed, linked trial.
-- Existing RLS and service-role-only permissions continue to protect this JSON.
alter table public.subscription_trial_claims
  add column if not exists checkout_session jsonb;
