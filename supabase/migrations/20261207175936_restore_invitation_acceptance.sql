-- Invitation acceptance must validate auth.users and update membership atomically.
-- Keep the privileged implementation outside the exposed API schema. The public
-- RPC runs as the caller and delegates only this token-bound operation.
create schema if not exists private;
revoke create on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create or replace function private.accept_organization_invitation(token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
 invitation public.organization_invitations;
 me public.profiles;
 verified_email text;
 caller_id uuid := auth.uid();
begin
 if caller_id is null then
  raise exception 'Sign in with a verified email to accept';
 end if;
 select * into me from public.profiles where id=caller_id and active for update;
 select email into verified_email from auth.users
  where id=caller_id and email_confirmed_at is not null;
 if me.id is null or verified_email is null then
  raise exception 'Sign in with a verified email to accept';
 end if;
 select * into invitation from public.organization_invitations
  where token_hash=encode(sha256(convert_to(token,'UTF8')),'hex') for update;
 if invitation.id is null or invitation.expires_at<=now()
  or invitation.accepted_at is not null or invitation.email<>lower(verified_email) then
  raise exception 'Invitation is invalid, expired, or belongs to another email';
 end if;
 if invitation.organization_id=me.organization_id then
  raise exception 'You already belong to this organization';
 end if;
 if exists(select 1 from public.app_records where organization_id=me.organization_id)
  or (select count(*) from public.profiles where organization_id=me.organization_id and active)>1 then
  raise exception 'This account already belongs to an organization with records or colleagues. Use a new account.';
 end if;
 update public.profiles set organization_id=invitation.organization_id,role=invitation.role where id=caller_id;
 update public.organization_invitations set accepted_at=now() where id=invitation.id;
end
$$;
revoke all on function private.accept_organization_invitation(text) from public, anon, authenticated;
grant execute on function private.accept_organization_invitation(text) to authenticated, service_role;

create or replace function public.accept_invitation(token text)
returns void language sql security invoker set search_path = '' as $$
 select private.accept_organization_invitation(token)
$$;
revoke all on function public.accept_invitation(text) from public, anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated, service_role;

comment on function public.accept_invitation(text) is
 'Accept a single-use organisation invitation for the authenticated, verified email recipient.';
