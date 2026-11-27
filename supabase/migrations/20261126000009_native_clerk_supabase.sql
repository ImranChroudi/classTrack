-- ============================================================================
-- ClassTrack · 0009 Native Clerk ↔ Supabase integration
--
-- Clerk's native Supabase provider is the recommended integration (the old
-- `supabase` JWT template is deprecated). Supabase accepts the default Clerk
-- session token, so the frontend calls getToken() without a template.
--
-- This migration:
--   * adds rpc_my_institution() for direct client reads that must not depend
--     on auth.uid() (Clerk `sub` is not a UUID);
--   * makes rpc_sync_clerk_profile() work with the default Clerk token, where
--     email/name/role claims may be absent. The Clerk webhook is the primary
--     profile provisioner; this RPC is an idempotent fallback.
-- ============================================================================

create or replace function public.rpc_my_institution()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := public.fn_workspace_user_id();
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', i.id,
    'name', i.name,
    'slug', i.slug,
    'timezone', i.timezone
  ) into v_result
  from public.profiles p
  join public.institutions i on i.id = p.institution_id
  where p.id = v_user
    and p.deleted_at is null
    and p.status = 'active'
    and i.deleted_at is null;

  if v_result is null then
    raise exception 'No active institution is linked to this profile' using errcode = '42501';
  end if;

  return v_result;
end;
$$;

revoke all on function public.rpc_my_institution() from public, anon;
grant execute on function public.rpc_my_institution() to authenticated;

create or replace function public.rpc_sync_clerk_profile()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clerk_id        text := nullif(auth.jwt() ->> 'sub', '');
  v_email           text := lower(btrim(coalesce(
                       auth.jwt() ->> 'email',
                       auth.jwt() ->> 'email_address',
                       auth.jwt() ->> 'primary_email_address',
                       ''
                     )));
  v_role_claim      text := lower(btrim(coalesce(auth.jwt() ->> 'app_role', '')));
  v_requested_role  text := lower(btrim(coalesce(auth.jwt() ->> 'requested_role', '')));
  v_status_claim    text := lower(btrim(coalesce(auth.jwt() ->> 'app_status', '')));
  v_first           text := nullif(btrim(coalesce(auth.jwt() ->> 'given_name', '')), '');
  v_last            text := nullif(btrim(coalesce(auth.jwt() ->> 'family_name', '')), '');
  v_institution_raw text := nullif(btrim(coalesce(auth.jwt() ->> 'institution_id', '')), '');
  v_institution     uuid;
  v_role            text;
  v_status          text;
  v_profile         public.profiles;
  v_uuid_pattern    text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if v_clerk_id is null then
    raise exception 'A signed-in Clerk session is required to sync a profile'
      using errcode = '42501';
  end if;

  -- Supabase Auth callers keep the trigger-provisioned profile.
  if v_clerk_id ~ v_uuid_pattern then
    select * into v_profile
      from public.profiles p
      where p.id = v_clerk_id::uuid and p.deleted_at is null;
    if not found then
      raise exception 'No active profile exists for this Supabase Auth user'
        using errcode = '42501';
    end if;
    return jsonb_build_object(
      'id', v_profile.id,
      'clerk_id', v_profile.clerk_id,
      'institution_id', v_profile.institution_id,
      'role', v_profile.role::text,
      'status', v_profile.status::text,
      'first_name', v_profile.first_name,
      'last_name', v_profile.last_name,
      'email', v_profile.email
    );
  end if;

  -- Primary path: the Clerk webhook already provisioned this profile. The
  -- default native token may not include email/name/role claims, so only
  -- update fields that are actually present.
  select * into v_profile
    from public.profiles p
    where p.clerk_id = v_clerk_id and p.deleted_at is null;

  if found then
    if v_role_claim in ('student', 'teacher', 'admin') then
      v_role := v_role_claim;
    end if;
    if v_status_claim in ('active', 'invited', 'suspended') then
      v_status := v_status_claim;
    end if;

    update public.profiles p set
      email = case when v_email <> '' then v_email else p.email end,
      role = coalesce(v_role, p.role::text)::public.user_role,
      status = coalesce(v_status, p.status::text)::public.profile_status,
      first_name = coalesce(v_first, p.first_name),
      last_name = coalesce(v_last, p.last_name),
      last_active_at = now(),
      updated_at = now()
    where p.id = v_profile.id
    returning * into v_profile;

    return jsonb_build_object(
      'id', v_profile.id,
      'clerk_id', v_profile.clerk_id,
      'institution_id', v_profile.institution_id,
      'role', v_profile.role::text,
      'status', v_profile.status::text,
      'first_name', v_profile.first_name,
      'last_name', v_profile.last_name,
      'email', v_profile.email
    );
  end if;

  -- Fallback provisioning when the webhook is unavailable (local/dev).
  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'The Clerk token is missing a valid email claim'
      using errcode = '42501';
  end if;

  if v_role_claim in ('student', 'teacher', 'admin') then
    v_role := v_role_claim;
  elsif v_requested_role in ('student', 'teacher') then
    v_role := v_requested_role;
  end if;

  if v_status_claim in ('invited', 'suspended') then
    v_status := v_status_claim;
  elsif v_requested_role = 'teacher' and v_role_claim not in ('teacher', 'admin') then
    v_status := 'invited';
  else
    v_status := 'active';
  end if;

  if v_institution_raw ~ v_uuid_pattern then
    select i.id into v_institution
      from public.institutions i
      where i.id = v_institution_raw::uuid and i.deleted_at is null;
  end if;
  if v_institution is null then
    select i.id into v_institution
      from public.institutions i
      where i.deleted_at is null
      order by i.created_at, i.id
      limit 1;
    if v_institution is null then
      raise exception 'No active institution is configured'
        using errcode = '42501';
    end if;
    if exists (
      select 1 from public.institutions i
      where i.deleted_at is null and i.id <> v_institution
    ) then
      raise exception 'The Clerk token must include institution_id when multiple institutions are active'
        using errcode = '42501';
    end if;
  end if;

  select * into v_profile
    from public.profiles p
    where p.institution_id = v_institution
      and lower(p.email) = v_email
      and p.deleted_at is null
      and p.clerk_id is null
    order by p.created_at, p.id
    limit 1;

  if found then
    update public.profiles p set
      clerk_id = v_clerk_id,
      email = v_email,
      role = coalesce(v_role, p.role::text)::public.user_role,
      status = v_status::public.profile_status,
      first_name = coalesce(v_first, p.first_name),
      last_name = coalesce(v_last, p.last_name),
      last_active_at = now(),
      updated_at = now()
    where p.id = v_profile.id
    returning * into v_profile;
  else
    insert into public.profiles (
      id, institution_id, clerk_id, role, first_name, last_name,
      email, status, last_active_at
    )
    values (
      gen_random_uuid(), v_institution, v_clerk_id,
      coalesce(v_role, 'student')::public.user_role,
      coalesce(v_first, 'New'), coalesce(v_last, 'User'),
      v_email, v_status::public.profile_status, now()
    )
    returning * into v_profile;
  end if;

  if v_profile.role = 'student'
     and not exists (
       select 1 from public.students s
       where s.profile_id = v_profile.id
          or (s.institution_id = v_institution
              and lower(s.email) = v_email
              and s.deleted_at is null)
     )
  then
    insert into public.students (
      institution_id, profile_id, student_number, first_name, last_name,
      email, program, year_level
    )
    values (
      v_institution, v_profile.id, 'STU-' || substr(v_profile.id::text, 1, 8),
      v_profile.first_name, v_profile.last_name, v_profile.email, 'BSc', 1
    );
  end if;

  return jsonb_build_object(
    'id', v_profile.id,
    'clerk_id', v_profile.clerk_id,
    'institution_id', v_profile.institution_id,
    'role', v_profile.role::text,
    'status', v_profile.status::text,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'email', v_profile.email
  );
end;
$$;

revoke all on function public.rpc_sync_clerk_profile() from public, anon;
grant execute on function public.rpc_sync_clerk_profile() to authenticated;
