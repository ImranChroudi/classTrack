-- ============================================================================
-- ClassTrack · 0008 Clerk ↔ Supabase profile sync
--
-- Clerk owns authentication. Supabase stores the application profile and links
-- it to the Clerk user through public.profiles.clerk_id. A Clerk JWT template
-- named `supabase` must provide the signed claims documented in README.md.
--
-- The RPC is deliberately the only client entry point: it trusts the token's
-- `sub` (the Clerk user ID) and its signed role/status claims, never values
-- supplied by the browser. Teacher/admin roles can therefore only be granted
-- by changing Clerk publicMetadata, which the user cannot edit directly.
-- ============================================================================

-- Clerk users have no auth.users row, so profiles cannot keep a foreign key to
-- auth.users. Generated UUIDs are still used because the rest of the schema
-- (classes.teacher_id, enrollments, audit logs, ...) references profiles.id.
alter table public.profiles
  drop constraint if exists profiles_id_fkey;

alter table public.profiles
  add column if not exists clerk_id text unique;

create unique index if not exists profiles_clerk_id_live_uq
  on public.profiles (clerk_id) where clerk_id is not null;

create or replace function public.rpc_sync_clerk_profile()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clerk_id       text := nullif(auth.jwt() ->> 'sub', '');
  v_email          text := lower(btrim(coalesce(
                      auth.jwt() ->> 'email',
                      auth.jwt() ->> 'email_address',
                      auth.jwt() ->> 'primary_email_address',
                      ''
                    )));
  v_role_claim     text := lower(btrim(coalesce(auth.jwt() ->> 'app_role', '')));
  v_requested_role text := lower(btrim(coalesce(auth.jwt() ->> 'requested_role', '')));
  v_status_claim   text := lower(btrim(coalesce(auth.jwt() ->> 'app_status', '')));
  v_first          text := nullif(btrim(coalesce(auth.jwt() ->> 'given_name', '')), '');
  v_last           text := nullif(btrim(coalesce(auth.jwt() ->> 'family_name', '')), '');
  v_institution_raw text := nullif(btrim(coalesce(auth.jwt() ->> 'institution_id', '')), '');
  v_institution    uuid;
  v_role           text;
  v_status         text;
  v_profile        public.profiles;
  v_uuid_pattern   text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if v_clerk_id is null then
    raise exception 'A signed-in Clerk session is required to sync a profile'
      using errcode = '42501';
  end if;

  -- Supabase Auth callers keep the existing trigger-provisioned profile; there
  -- is nothing to link for a UUID sub.
  if v_clerk_id ~ v_uuid_pattern then
    select * into v_profile
      from public.profiles p
      where p.id = v_clerk_id::uuid and p.deleted_at is null;
    if not found then
      raise exception 'No active profile exists for this Supabase Auth user'
        using errcode = '42501';
    end if;
  else
    if v_email = '' or position('@' in v_email) = 0 then
      raise exception 'The Clerk token is missing a valid email claim'
        using errcode = '42501';
    end if;

    if v_role_claim in ('student', 'teacher', 'admin') then
      v_role := v_role_claim;
    elsif v_requested_role in ('student', 'teacher') then
      -- Requested through client-writable metadata. Teacher requests are
      -- created as invited accounts until an administrator activates them.
      v_role := v_requested_role;
    end if;
    -- Absent status means an active account; an explicitly invited/suspended
    -- status in Clerk publicMetadata is honoured. A self-service teacher
    -- request is never auto-activated.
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

    -- 1. Returning Clerk user: keep the UUID and tenant, refresh directory data.
    select * into v_profile
      from public.profiles p
      where p.clerk_id = v_clerk_id and p.deleted_at is null;

    if found then
      update public.profiles p set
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
      -- 2. Pre-provisioned teacher/admin profile: link it by email instead of
      --    creating a duplicate. Role stays as provisioned when the JWT has no
      --    app_role claim; an explicit claim from Clerk always wins.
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
        -- 3. Brand-new public signup: Clerk publicMetadata decides the role;
        --    without a role claim the account is a student.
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
    end if;

    -- Mirror the old auth trigger so student accounts appear in the roster.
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
