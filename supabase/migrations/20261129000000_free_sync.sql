-- Sync across devices is free for every signed-in account for now, while
-- Premium is paused (src/premium/config.ts, SYNC_FREE in
-- src/premium/entitlement.ts).
--
-- can_sync(uid) now only checks that a signed-in user asks about themselves.
-- sync_require_user and the row-level security policies already go through
-- can_sync, so nothing else changes. To make sync Premium again, restore the
-- body from 20261115000000_premium_sync.sql in a new migration.

create or replace function public.can_sync(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- A signed-in user may only ask about themselves.
  if auth.uid() is not null and p_user_id is distinct from auth.uid() then
    return false;
  end if;
  return p_user_id is not null;
end;
$$;

revoke execute on function public.can_sync(uuid) from public, anon;
grant execute on function public.can_sync(uuid) to authenticated, service_role;
