-- ============================================================================
-- 0002 — allow self-service teacher sign-up
-- ----------------------------------------------------------------------------
-- Run this patch if you already applied 0001 before teacher self-signup was
-- supported. It replaces public.sync_profile so a new account may choose the
-- teacher or student workspace, and an existing self-service student profile
-- can upgrade to teacher. Administrator profiles stay invitation-only.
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
  v_role text;
  v_class public.classes%rowtype;
  v_student public.students%rowtype;
  v_student_number text;
begin
  if v_clerk is null then
    raise exception 'Missing Clerk identity.' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where clerk_id = v_clerk limit 1;

  if v_profile.id is null and nullif(trim(p_email), '') is not null then
    select * into v_profile
    from public.profiles
    where lower(email) = lower(trim(p_email))
      and (clerk_id is null or clerk_id = v_clerk)
    limit 1;
  end if;

  if v_profile.id is not null then
    perform set_config('app.classtrack_profile_admin', 'on', true);
    update public.profiles
    set clerk_id = v_clerk,
        full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
        email = coalesce(nullif(trim(p_email), ''), email),
        avatar_url = coalesce(p_avatar_url, avatar_url),
        status = case when status = 'invited' then 'active' else status end,
        -- A self-service student may upgrade to the teacher workspace. Admin
        -- profiles stay administrator-only and can never be created this way.
        role = case
          when v_profile.role = 'admin' then 'admin'
          when lower(coalesce(trim(p_role), '')) = 'teacher' then 'teacher'
          else v_profile.role
        end,
        title = case
          when v_profile.role = 'student' and lower(coalesce(trim(p_role), '')) = 'teacher'
            then coalesce(nullif(v_profile.title, ''), 'Enseignant')
          else v_profile.title
        end
    where id = v_profile.id
    returning * into v_profile;
    perform set_config('app.classtrack_profile_admin', 'off', true);
  else
    select * into v_institution from public.institutions order by created_at limit 1;
    if v_institution.id is null then
      raise exception 'No institution is configured. Run supabase/seed.sql first.' using errcode = 'P0001';
    end if;

    -- New self-service accounts can choose the teacher or student workspace.
    -- Administrator profiles stay invitation-only and are linked by email in
    -- the branch above.
    v_role := case
      when lower(coalesce(trim(p_role), '')) = 'teacher' then 'teacher'
      else 'student'
    end;

    insert into public.profiles (
      institution_id, clerk_id, role, full_name, email, avatar_url, status, title
    ) values (
      v_institution.id,
      v_clerk,
      v_role,
      coalesce(nullif(trim(p_full_name), ''), split_part(coalesce(p_email, 'New user'), '@', 1)),
      coalesce(nullif(trim(p_email), ''), concat(v_clerk, '@clerk.local')),
      p_avatar_url,
      'active',
      case when v_role = 'teacher' then 'Enseignant' when v_role = 'admin' then 'Administration' else null end
    )
    returning * into v_profile;

  end if;

  select * into v_institution from public.institutions where id = v_profile.institution_id;

  if v_profile.role = 'student' then
    select * into v_student
    from public.students
    where lower(email) = lower(v_profile.email)
    order by (profile_id = v_profile.id) desc
    limit 1;

    if v_student.id is not null then
      if v_student.profile_id is null or v_student.profile_id = v_profile.id then
        update public.students
        set profile_id = v_profile.id,
            full_name = v_profile.full_name,
            email = v_profile.email
        where id = v_student.id;
      end if;
    else
      select * into v_class from public.classes
      where institution_id = v_institution.id and status = 'active'
      order by code
      limit 1;

      if v_class.id is not null then
        select concat(to_char(now(), 'YYYY'), '-', lpad((count(*) + 1)::text, 4, '0'))
        into v_student_number
        from public.students;

        insert into public.students (
          institution_id, class_id, profile_id, full_name, email, student_number, program, level, status
        ) values (
          v_institution.id,
          v_class.id,
          v_profile.id,
          v_profile.full_name,
          v_profile.email,
          v_student_number,
          v_class.department,
          v_class.level,
          'active'
        )
        on conflict (student_number) do nothing;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'institution', to_jsonb(v_institution),
    'mode', 'cloud'
  );
end;
$$;

grant execute on function public.sync_profile(text, text, text, text) to authenticated;
