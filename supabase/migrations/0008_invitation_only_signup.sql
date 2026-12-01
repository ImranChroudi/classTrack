-- ============================================================================
-- 0008 — require invitations and student records
-- ----------------------------------------------------------------------------
-- Teachers and administrators may only sign up when an invited profile exists
-- with the same name and email. Students may only sign up when a matching
-- record exists in public.students. The app no longer creates teacher or
-- student records automatically during onboarding.
-- Safe to run more than once.
-- ============================================================================

create or replace function public.sync_profile(
  p_full_name text,
  p_email text,
  p_avatar_url text default null,
  p_role text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clerk text := public.ct_clerk_id();
  v_profile public.profiles%rowtype;
  v_institution public.institutions%rowtype;
  v_role text := lower(coalesce(trim(p_role), ''));
  v_name text := nullif(trim(p_full_name), '');
  v_email text := nullif(trim(p_email), '');
  v_student public.students%rowtype;
begin
  if v_clerk is null then
    raise exception 'Missing Clerk identity.' using errcode = '28000';
  end if;
  if v_name is null or v_email is null then
    raise exception 'Your name and email are required.' using errcode = '22023';
  end if;

  -- A profile already linked to this Clerk identity is a returning user.
  select * into v_profile from public.profiles where clerk_id = v_clerk limit 1;

  if v_profile.id is not null then
    if v_profile.status = 'suspended' then
      raise exception 'Your account is suspended. Contact your administrator.' using errcode = '42501';
    end if;

    perform set_config('app.classtrack_profile_admin', 'on', true);
    update public.profiles
    set full_name = v_name,
        email = v_email,
        avatar_url = coalesce(p_avatar_url, avatar_url),
        status = case when status = 'invited' then 'active' else status end
    where id = v_profile.id
    returning * into v_profile;
    perform set_config('app.classtrack_profile_admin', 'off', true);
  else
    -- Administrator invitations are linked whatever workspace was selected.
    select * into v_profile
    from public.profiles
    where lower(email) = lower(v_email)
      and lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) =
          lower(regexp_replace(v_name, '\s+', ' ', 'g'))
      and role = 'admin'
      and (clerk_id is null or clerk_id = v_clerk)
    limit 1;

    if v_profile.id is not null then
      if v_profile.status = 'suspended' then
        raise exception 'Your account is suspended. Contact your administrator.' using errcode = '42501';
      end if;

      perform set_config('app.classtrack_profile_admin', 'on', true);
      update public.profiles
      set clerk_id = v_clerk,
          full_name = v_name,
          email = v_email,
          avatar_url = coalesce(p_avatar_url, avatar_url),
          status = case when status = 'invited' then 'active' else status end
      where id = v_profile.id
      returning * into v_profile;
      perform set_config('app.classtrack_profile_admin', 'off', true);

    elsif v_role in ('teacher', 'admin') then
      -- Teachers must already exist as an invitation created by the
      -- institution. Both the name and the email must match.
      select * into v_profile
      from public.profiles
      where lower(email) = lower(v_email)
        and lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) =
            lower(regexp_replace(v_name, '\s+', ' ', 'g'))
        and role = v_role
        and (clerk_id is null or clerk_id = v_clerk)
      limit 1;

      if v_profile.id is null then
        raise exception 'No % invitation matches this name and email. Ask your administrator to invite you with the exact name and email.', v_role
          using errcode = '42501';
      end if;
      if v_profile.status = 'suspended' then
        raise exception 'Your account is suspended. Contact your administrator.' using errcode = '42501';
      end if;

      perform set_config('app.classtrack_profile_admin', 'on', true);
      update public.profiles
      set clerk_id = v_clerk,
          full_name = v_name,
          email = v_email,
          avatar_url = coalesce(p_avatar_url, avatar_url),
          status = case when status = 'invited' then 'active' else status end
      where id = v_profile.id
      returning * into v_profile;
      perform set_config('app.classtrack_profile_admin', 'off', true);

    else
      -- Students must match a record the institution created in public.students.
      select * into v_student
      from public.students
      where lower(email) = lower(v_email)
        and lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) =
            lower(regexp_replace(v_name, '\s+', ' ', 'g'))
      order by (status = 'active') desc, created_at
      limit 1;

      if v_student.id is null then
        raise exception 'No student record matches this name and email. Ask your administrator to add you to a class first.'
          using errcode = '42501';
      end if;
      if v_student.status <> 'active' then
        raise exception 'Your student record is not active. Contact your administrator.' using errcode = '42501';
      end if;

      if v_student.profile_id is not null then
        select * into v_profile from public.profiles where id = v_student.profile_id;
      else
        select * into v_profile
        from public.profiles
        where lower(email) = lower(v_email)
          and (clerk_id is null or clerk_id = v_clerk)
        limit 1;

        if v_profile.id is not null and v_profile.role <> 'student' then
          raise exception 'This email is already registered as a %. Contact your administrator.', v_profile.role
            using errcode = '42501';
        end if;
      end if;

      if v_profile.id is not null then
        if v_profile.role <> 'student' then
          raise exception 'This student record is linked to a non-student profile. Contact your administrator.'
            using errcode = '42501';
        end if;
        if v_profile.clerk_id is not null and v_profile.clerk_id <> v_clerk then
          raise exception 'This student record is already linked to another account. Contact your administrator.'
            using errcode = '42501';
        end if;
        if v_profile.status = 'suspended' then
          raise exception 'Your account is suspended. Contact your administrator.' using errcode = '42501';
        end if;

        perform set_config('app.classtrack_profile_admin', 'on', true);
        update public.profiles
        set clerk_id = v_clerk,
            full_name = v_name,
            email = v_email,
            avatar_url = coalesce(p_avatar_url, avatar_url),
            status = 'active'
        where id = v_profile.id
        returning * into v_profile;
        perform set_config('app.classtrack_profile_admin', 'off', true);
      else
        if exists (select 1 from public.profiles where lower(email) = lower(v_email)) then
          raise exception 'This email is already registered. Contact your administrator.' using errcode = '42501';
        end if;

        insert into public.profiles (
          institution_id, clerk_id, role, full_name, email, avatar_url, status
        ) values (
          v_student.institution_id,
          v_clerk,
          'student',
          v_name,
          v_email,
          p_avatar_url,
          'active'
        )
        returning * into v_profile;
      end if;

      update public.students
      set profile_id = v_profile.id,
          full_name = v_profile.full_name,
          email = v_profile.email
      where id = v_student.id;
    end if;
  end if;

  select * into v_institution from public.institutions where id = v_profile.institution_id;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'institution', to_jsonb(v_institution),
    'mode', 'cloud'
  );
end;
$$;

grant execute on function public.sync_profile(text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
