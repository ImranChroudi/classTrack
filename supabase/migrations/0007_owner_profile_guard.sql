-- ============================================================================
-- 0007 — let the database owner manage profile roles
-- ----------------------------------------------------------------------------
-- The profile guard blocked role/status/institution changes made from the
-- Supabase SQL editor or table editor because those sessions have no JWT and
-- therefore no administrator profile. Direct database sessions and the
-- service role are now trusted, while normal signed-in users still cannot
-- promote themselves or move to another institution.
-- Safe to run more than once.
-- ============================================================================

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claims jsonb;
begin
  if current_setting('app.classtrack_profile_admin', true) = 'on' then
    return new;
  end if;

  -- Direct database sessions (SQL editor, migrations, table editor) and the
  -- service role are trusted. End-user API requests always carry JWT claims.
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    v_claims := null;
  end;

  if session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  if v_claims is null or coalesce(v_claims ->> 'role', '') = 'service_role' then
    return new;
  end if;

  if public.ct_is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.status is distinct from old.status
     or new.institution_id is distinct from old.institution_id
     or new.clerk_id is distinct from old.clerk_id then
    raise exception 'Only an administrator can change role, status, institution or identity link.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
