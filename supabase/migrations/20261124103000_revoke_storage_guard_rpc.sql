-- Storage enforcement is intended to run only from its trigger.
-- Prevent direct PostgREST RPC execution of this SECURITY DEFINER trigger function.
revoke execute on function public.enforce_subscription_storage_writes() from public, anon, authenticated;
