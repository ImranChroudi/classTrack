-- ClassTrack · 0007 Class/module/student management RPCs
--
-- These functions are the only write path used by the management screens.
-- They are SECURITY DEFINER so they can write audit/import tables that clients
-- cannot write directly. Every function re-checks the caller's identity,
-- institution and ownership before touching data.
--
-- Clerk + Supabase: a Clerk JWT template named `supabase` is passed to
-- supabase-js as an access token. Its `sub` is the Clerk user ID; the caller is
-- resolved through public.profiles.clerk_id. Supabase Auth sessions are used
-- only when no Clerk session is active; their `sub` is already a UUID.

-- Link Clerk users to the UUID-keyed profile rows provisioned by the app.
alter table public.profiles
  add column if not exists clerk_id text unique;
create index if not exists profiles_clerk_id_idx
  on public.profiles (clerk_id) where clerk_id is not null;

-- A removed student may legitimately be re-added with the same official ID or
-- email. The core uniqueness constraints include soft-deleted rows, so replace
-- them with partial unique indexes over the live roster only.
alter table public.students drop constraint if exists students_number_uq;
alter table public.students drop constraint if exists students_email_uq;
update public.students
  set student_number = upper(student_number), email = lower(email)
  where student_number is distinct from upper(student_number)
     or email is distinct from lower(email);
create unique index if not exists students_number_live_uq
  on public.students (institution_id, upper(student_number)) where deleted_at is null;
create unique index if not exists students_email_live_uq
  on public.students (institution_id, lower(email)) where deleted_at is null;

-- Persist the schedule fields edited in the Classes screen.
alter table public.classes
  add column if not exists start_time time,
  add column if not exists end_time time,
  add column if not exists meeting_days text[] not null default '{}'::text[];

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'classes_time_valid') then
    alter table public.classes
      add constraint classes_time_valid
      check (start_time is null or end_time is null or end_time > start_time);
  end if;
end $$;

-- Replace earlier signatures if this migration is reapplied during development.
drop function if exists public.rpc_workspace_snapshot();
drop function if exists public.rpc_save_class(uuid, text, text, text, text, integer, text, time, time, text[], boolean);
drop function if exists public.rpc_delete_class(uuid);
drop function if exists public.rpc_save_module(uuid, text, text, text, text, uuid[], boolean);
drop function if exists public.rpc_delete_module(uuid);
drop function if exists public.rpc_upsert_student(uuid, text, text, text, text, text, integer, uuid);
drop function if exists public.rpc_delete_student(uuid);
drop function if exists public.rpc_commit_student_import(uuid, jsonb);
drop function if exists public.rpc_commit_student_import(uuid, jsonb, text, text);

-- ---------------------------------------------------------------------------
-- Internal helpers (not executable by clients)
-- ---------------------------------------------------------------------------
create or replace function public.fn_workspace_jwt_sub()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select nullif(auth.jwt() ->> 'sub', '')
$$;

create or replace function public.fn_workspace_user_id()
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_sub text := public.fn_workspace_jwt_sub();
  v_id uuid;
begin
  if v_sub is null then
    return null;
  end if;
  -- Supabase Auth: sub is already a profile UUID.
  if v_sub ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return v_sub::uuid;
  end if;
  -- Clerk: sub is e.g. user_xxx, mapped to the linked active profile.
  select p.id into v_id
  from public.profiles p
  where p.clerk_id = v_sub
    and p.deleted_at is null
    and p.status = 'active';
  return v_id;
end;
$$;

create or replace function public.fn_workspace_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.role::text
  from public.profiles p
  where p.id = public.fn_workspace_user_id()
    and p.deleted_at is null
    and p.status = 'active'
$$;

create or replace function public.fn_workspace_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or coalesce(public.fn_workspace_role() = 'admin', false)
$$;

create or replace function public.fn_workspace_is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.fn_workspace_role() = 'teacher', false)
$$;

create or replace function public.fn_workspace_can_manage()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.fn_workspace_user_id() is not null
     and (public.fn_workspace_is_admin() or public.fn_workspace_is_teacher())
$$;

create or replace function public.fn_workspace_institution_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.institution_id
  from public.profiles p
  where p.id = public.fn_workspace_user_id()
    and p.deleted_at is null
    and p.status = 'active'
$$;

create or replace function public.fn_workspace_term_id(p_institution uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select id from public.terms
      where institution_id = p_institution and is_active
      order by starts_on desc, created_at desc limit 1),
    (select id from public.terms
      where institution_id = p_institution
      order by starts_on desc, created_at desc limit 1)
  )
$$;

-- Admins do not own classes/modules themselves; attribute new records to an
-- active teacher in the same institution so the owner triggers stay satisfied.
create or replace function public.fn_workspace_owner_id(p_institution uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when public.fn_workspace_is_teacher() then public.fn_workspace_user_id()
    when public.fn_workspace_is_admin() then (
      select id from public.profiles
      where institution_id = p_institution
        and role = 'teacher'
        and deleted_at is null
        and status = 'active'
      order by created_at limit 1
    )
    else null
  end
$$;

create or replace function public.fn_workspace_owns_class(p_class_id uuid, p_institution uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.classes c
    where c.id = p_class_id
      and c.institution_id = p_institution
      and c.deleted_at is null
      and not c.is_archived
      and (public.fn_workspace_is_admin() or c.teacher_id = public.fn_workspace_user_id())
  )
$$;

create or replace function public.fn_workspace_owns_student(p_student_id uuid, p_institution uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.fn_workspace_is_admin() or exists (
    select 1 from public.enrollments e
    join public.classes c on c.id = e.class_id
    where e.student_id = p_student_id
      and e.status = 'active'
      and e.deleted_at is null
      and c.institution_id = p_institution
      and c.deleted_at is null
      and c.teacher_id = public.fn_workspace_user_id()
  )
$$;

create or replace function public.fn_workspace_log(
  p_institution uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_after jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.audit_logs (institution_id, actor_id, action, entity_type, entity_id, after_data)
  values (p_institution, public.fn_workspace_user_id(), p_action, p_entity_type, p_entity_id, p_after);
end;
$$;

revoke all on function public.fn_workspace_jwt_sub() from public, anon, authenticated;
revoke all on function public.fn_workspace_user_id() from public, anon, authenticated;
revoke all on function public.fn_workspace_role() from public, anon, authenticated;
revoke all on function public.fn_workspace_is_admin() from public, anon, authenticated;
revoke all on function public.fn_workspace_is_teacher() from public, anon, authenticated;
revoke all on function public.fn_workspace_can_manage() from public, anon, authenticated;
revoke all on function public.fn_workspace_institution_id() from public, anon, authenticated;
revoke all on function public.fn_workspace_term_id(uuid) from public, anon, authenticated;
revoke all on function public.fn_workspace_owner_id(uuid) from public, anon, authenticated;
revoke all on function public.fn_workspace_owns_class(uuid, uuid) from public, anon, authenticated;
revoke all on function public.fn_workspace_owns_student(uuid, uuid) from public, anon, authenticated;
revoke all on function public.fn_workspace_log(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Read model: exactly the data the management screens render
-- ---------------------------------------------------------------------------
create or replace function public.rpc_workspace_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := public.fn_workspace_user_id();
  v_institution uuid;
  v_admin boolean;
  v_result jsonb;
begin
  if v_user is null or not public.fn_workspace_can_manage() then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();
  v_admin := public.fn_workspace_is_admin();
  if v_institution is null then
    raise exception 'Profile is not linked to an institution' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'code', c.code,
        'title', c.title,
        'description', coalesce(c.description, ''),
        'room', coalesce(c.room, ''),
        'color', c.color,
        'days', coalesce(c.meeting_days, '{}'::text[]),
        'start', coalesce(left(c.start_time::text, 5), '09:00'),
        'end', coalesce(left(c.end_time::text, 5), '10:30'),
        'schedule', concat_ws(
          ' · ',
          case when coalesce(array_length(c.meeting_days, 1), 0) > 0
            then array_to_string(c.meeting_days, ' & ') else 'TBD' end,
          concat(coalesce(left(c.start_time::text, 5), '09:00'), ' – ',
                 coalesce(left(c.end_time::text, 5), '10:30'))
        ),
        'expectedStudents', c.expected_students,
        'students', coalesce(ca.students, 0),
        'sessions', coalesce(ca.sessions_held, 0),
        'attendance', ca.attendance_rate,
        'moduleIds', coalesce((
          select jsonb_agg(cm.module_id order by m.code)
          from public.class_modules cm
          join public.modules m on m.id = cm.module_id
          where cm.class_id = c.id and m.deleted_at is null
        ), '[]'::jsonb),
        'teacher', trim(coalesce(t.first_name, '') || ' ' || coalesce(t.last_name, '')),
        'term', term.name,
        'isArchived', c.is_archived,
        'status', case when c.is_archived then 'archived' else 'active' end
      ) order by c.created_at desc)
      from public.classes c
      left join public.v_class_attendance ca on ca.class_id = c.id
      left join public.profiles t on t.id = c.teacher_id
      left join public.terms term on term.id = c.term_id
      where c.institution_id = v_institution
        and c.deleted_at is null
        and (v_admin or c.teacher_id = v_user)
    ), '[]'::jsonb),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'code', m.code,
        'title', m.title,
        'description', coalesce(m.description, ''),
        'color', m.color,
        'classIds', coalesce((
          select jsonb_agg(cm.class_id order by c.code)
          from public.class_modules cm
          join public.classes c on c.id = cm.class_id
          where cm.module_id = m.id
            and c.institution_id = v_institution
            and c.deleted_at is null
            and (v_admin or c.teacher_id = v_user)
        ), '[]'::jsonb),
        'isArchived', m.is_archived
      ) order by m.created_at desc)
      from public.modules m
      where m.institution_id = v_institution
        and m.deleted_at is null
        and (v_admin or m.owner_teacher_id = v_user)
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'student_number', s.student_number,
        'first_name', s.first_name,
        'last_name', s.last_name,
        'email', s.email,
        'program', s.program,
        'year_level', s.year_level,
        'attendance_rate', sa.attendance_rate,
        'records', sa.records,
        'absent_count', coalesce(sa.absent_count, 0),
        'late_count', coalesce(sa.late_count, 0),
        'risk_level', s.risk_level,
        'phone', s.phone,
        'classes', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', c.id, 'code', c.code, 'title', c.title
          ) order by c.code)
          from public.enrollments e
          join public.classes c on c.id = e.class_id
          where e.student_id = s.id
            and e.status = 'active'
            and e.deleted_at is null
            and c.institution_id = v_institution
            and c.deleted_at is null
            and (v_admin or c.teacher_id = v_user)
        ), '[]'::jsonb)
      ) order by s.created_at desc)
      from public.students s
      left join public.v_student_attendance sa on sa.student_id = s.id
      where s.institution_id = v_institution
        and s.deleted_at is null
        and (
          v_admin
          or exists (
            select 1 from public.enrollments e
            join public.classes c on c.id = e.class_id
            where e.student_id = s.id
              and e.status = 'active'
              and e.deleted_at is null
              and c.teacher_id = v_user
              and c.deleted_at is null
          )
        )
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Classes
-- ---------------------------------------------------------------------------
create or replace function public.rpc_save_class(
  p_id uuid,
  p_code text,
  p_title text,
  p_description text default '',
  p_room text default '',
  p_expected_students integer default 30,
  p_color text default '#2563EB',
  p_start_time time default '09:00',
  p_end_time time default '10:30',
  p_days text[] default '{}',
  p_is_archived boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_owner uuid;
  v_term uuid;
  v_id uuid;
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can save classes' using errcode = '42501';
  end if;
  if p_start_time is not null and p_end_time is not null and p_end_time <= p_start_time then
    raise exception 'End time must be after start time' using errcode = '22023';
  end if;

  v_institution := public.fn_workspace_institution_id();
  if v_institution is null then
    raise exception 'Profile is not linked to an institution' using errcode = '42501';
  end if;

  if p_id is null then
    -- New records need an owner and a term; existing records keep theirs.
    v_owner := public.fn_workspace_owner_id(v_institution);
    v_term := public.fn_workspace_term_id(v_institution);
    if v_owner is null or v_term is null then
      raise exception 'Workspace is not configured (an active teacher and term are required)' using errcode = '42501';
    end if;
    insert into public.classes (
      institution_id, term_id, teacher_id, code, title, description, room,
      color, expected_students, is_archived, start_time, end_time, meeting_days
    ) values (
      v_institution, v_term, v_owner, upper(btrim(p_code)), btrim(p_title),
      coalesce(p_description, ''), nullif(btrim(coalesce(p_room, '')), ''),
      p_color, p_expected_students, p_is_archived, p_start_time, p_end_time,
      coalesce(p_days, '{}'::text[])
    ) returning id into v_id;
  else
    update public.classes c set
      code = upper(btrim(p_code)),
      title = btrim(p_title),
      description = coalesce(p_description, ''),
      room = nullif(btrim(coalesce(p_room, '')), ''),
      color = p_color,
      expected_students = p_expected_students,
      is_archived = p_is_archived,
      start_time = p_start_time,
      end_time = p_end_time,
      meeting_days = coalesce(p_days, '{}'::text[])
    where c.id = p_id
      and c.institution_id = v_institution
      and (public.fn_workspace_is_admin() or c.teacher_id = public.fn_workspace_user_id())
    returning c.id into v_id;
  end if;
  if v_id is null then
    raise exception 'Class not found or not editable' using errcode = '42501';
  end if;

  perform public.fn_workspace_log(
    v_institution,
    case when p_id is null then 'class.create' else 'class.update' end,
    'class', v_id,
    jsonb_build_object('code', upper(btrim(p_code)), 'title', btrim(p_title))
  );
  return v_id;
end;
$$;

create or replace function public.rpc_delete_class(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_class public.classes;
  v_target uuid;
  v_enrollment record;
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can archive classes' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();

  select * into v_class from public.classes c
    where c.id = p_id
      and c.institution_id = v_institution
      and (public.fn_workspace_is_admin() or c.teacher_id = public.fn_workspace_user_id())
    for update;
  if not found then
    raise exception 'Class not found or not editable' using errcode = '42501';
  end if;

  select c.id into v_target from public.classes c
    where c.institution_id = v_institution
      and c.teacher_id = v_class.teacher_id
      and c.id <> p_id
      and c.deleted_at is null
      and not c.is_archived
    order by c.created_at desc limit 1;

  for v_enrollment in
    select e.* from public.enrollments e
      where e.class_id = p_id and e.status = 'active' and e.deleted_at is null
  loop
    if v_target is not null and not exists (
      select 1 from public.enrollments e2
        where e2.student_id = v_enrollment.student_id and e2.class_id = v_target
    ) then
      update public.enrollments e
        set class_id = v_target, enrolled_at = now()
        where e.id = v_enrollment.id;
    else
      update public.enrollments e
        set status = 'dropped'
        where e.id = v_enrollment.id;
    end if;
  end loop;

  update public.classes c set is_archived = true where c.id = p_id;
  perform public.fn_workspace_log(v_institution, 'class.delete', 'class', p_id,
    jsonb_build_object('code', v_class.code, 'reassigned_to', v_target));
end;
$$;

-- ---------------------------------------------------------------------------
-- Modules
-- ---------------------------------------------------------------------------
create or replace function public.rpc_save_module(
  p_id uuid,
  p_code text,
  p_title text,
  p_description text default '',
  p_color text default '#7C3AED',
  p_class_ids uuid[] default '{}',
  p_is_archived boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_owner uuid;
  v_term uuid;
  v_id uuid;
  v_requested uuid[] := coalesce(p_class_ids, '{}'::uuid[]);
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can save modules' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();
  if v_institution is null then
    raise exception 'Profile is not linked to an institution' using errcode = '42501';
  end if;

  if p_id is null then
    v_owner := public.fn_workspace_owner_id(v_institution);
    v_term := public.fn_workspace_term_id(v_institution);
    if v_owner is null or v_term is null then
      raise exception 'Workspace is not configured (an active teacher and term are required)' using errcode = '42501';
    end if;
    insert into public.modules (
      institution_id, term_id, owner_teacher_id, code, title, description, color, is_archived
    ) values (
      v_institution, v_term, v_owner, upper(btrim(p_code)), btrim(p_title),
      coalesce(p_description, ''), p_color, p_is_archived
    ) returning id into v_id;
  else
    update public.modules m set
      code = upper(btrim(p_code)),
      title = btrim(p_title),
      description = coalesce(p_description, ''),
      color = p_color,
      is_archived = p_is_archived
    where m.id = p_id
      and m.institution_id = v_institution
      and (public.fn_workspace_is_admin() or m.owner_teacher_id = public.fn_workspace_user_id())
    returning m.id into v_id;
  end if;
  if v_id is null then
    raise exception 'Module not found or not editable' using errcode = '42501';
  end if;

  -- Remove ONLY links that were explicitly unchecked. Deleting an unchanged
  -- class_modules row would cascade to sessions and attendance.
  delete from public.class_modules cm
    where cm.module_id = v_id
      and not (cm.class_id = any(v_requested))
      and public.fn_workspace_owns_class(cm.class_id, v_institution);

  insert into public.class_modules (institution_id, class_id, module_id)
  select v_institution, c.id, v_id
  from unnest(v_requested) as requested(class_id)
  join public.classes c on c.id = requested.class_id
  where c.institution_id = v_institution
    and c.deleted_at is null
    and not c.is_archived
    and public.fn_workspace_owns_class(c.id, v_institution)
  on conflict (class_id, module_id) do nothing;

  perform public.fn_workspace_log(
    v_institution,
    case when p_id is null then 'module.create' else 'module.update' end,
    'module', v_id,
    jsonb_build_object('code', upper(btrim(p_code)), 'classes', v_requested)
  );
  return v_id;
end;
$$;

create or replace function public.rpc_delete_module(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_module public.modules;
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can archive modules' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();

  select * into v_module from public.modules m
    where m.id = p_id
      and m.institution_id = v_institution
      and (public.fn_workspace_is_admin() or m.owner_teacher_id = public.fn_workspace_user_id())
    for update;
  if not found then
    raise exception 'Module not found or not editable' using errcode = '42501';
  end if;

  -- Archive only: keep class links, generated sessions and attendance history.
  update public.modules m set is_archived = true where m.id = p_id;
  perform public.fn_workspace_log(v_institution, 'module.delete', 'module', p_id,
    jsonb_build_object('code', v_module.code));
end;
$$;

-- ---------------------------------------------------------------------------
-- Students
-- ---------------------------------------------------------------------------
create or replace function public.rpc_upsert_student(
  p_id uuid,
  p_student_number text,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_program text,
  p_year_level integer,
  p_class_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_student uuid;
  v_number text := upper(btrim(coalesce(p_student_number, '')));
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can save students' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();
  if v_institution is null then
    raise exception 'Profile is not linked to an institution' using errcode = '42501';
  end if;
  if not public.fn_workspace_owns_class(p_class_id, v_institution) then
    raise exception 'Class not found or not editable' using errcode = '42501';
  end if;
  if v_number = '' or v_email = '' or position('@' in v_email) = 0
     or btrim(coalesce(p_first_name, '')) = '' or btrim(coalesce(p_last_name, '')) = ''
     or coalesce(p_year_level, 0) not between 1 and 8 then
    raise exception 'A valid student ID, name, year level and email are required' using errcode = '22023';
  end if;
  -- Soft-deleted students may be re-enrolled with the same ID/email.
  if exists (
    select 1 from public.students s
      where s.institution_id = v_institution
        and s.deleted_at is null
        and upper(s.student_number) = v_number
        and s.id is distinct from p_id
  ) then
    raise exception 'Student ID % is already in use', v_number using errcode = '23505';
  end if;
  if exists (
    select 1 from public.students s
      where s.institution_id = v_institution
        and s.deleted_at is null
        and lower(s.email) = v_email
        and s.id is distinct from p_id
  ) then
    raise exception 'Email % is already in use', v_email using errcode = '23505';
  end if;

  if p_id is null then
    insert into public.students (institution_id, student_number, first_name, last_name, email, program, year_level)
    values (v_institution, v_number, btrim(p_first_name), btrim(p_last_name), v_email,
            btrim(coalesce(p_program, 'Undeclared')), p_year_level)
    returning id into v_student;
  else
    update public.students s set
      student_number = v_number,
      first_name = btrim(p_first_name),
      last_name = btrim(p_last_name),
      email = v_email,
      program = btrim(coalesce(p_program, 'Undeclared')),
      year_level = p_year_level
    where s.id = p_id
      and s.institution_id = v_institution
      and s.deleted_at is null
      and public.fn_workspace_owns_student(s.id, v_institution)
    returning s.id into v_student;
  end if;
  if v_student is null then
    raise exception 'Student not found or not editable' using errcode = '42501';
  end if;

  -- One active class per student: close the previous enrolment first.
  update public.enrollments e set status = 'dropped'
    where e.student_id = v_student and e.status = 'active' and e.deleted_at is null;

  insert into public.enrollments (institution_id, student_id, class_id, status, enrolled_at)
  values (v_institution, v_student, p_class_id, 'active', now())
  on conflict (class_id, student_id) do update
    set status = 'active', enrolled_at = now(), deleted_at = null;

  perform public.fn_workspace_log(v_institution,
    case when p_id is null then 'student.create' else 'student.update' end,
    'student', v_student,
    jsonb_build_object('number', v_number, 'class_id', p_class_id));
  return v_student;
end;
$$;

create or replace function public.rpc_delete_student(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_student public.students;
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can remove students' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();

  select * into v_student from public.students s
    where s.id = p_id
      and s.institution_id = v_institution
      and s.deleted_at is null
      and public.fn_workspace_owns_student(s.id, v_institution)
    for update;
  if not found then
    raise exception 'Student not found or not editable' using errcode = '42501';
  end if;

  update public.students s set deleted_at = now() where s.id = p_id;
  update public.enrollments e set status = 'dropped'
    where e.student_id = p_id and e.status = 'active' and e.deleted_at is null;
  perform public.fn_workspace_log(v_institution, 'student.delete', 'student', p_id,
    jsonb_build_object('number', v_student.student_number));
end;
$$;

-- ---------------------------------------------------------------------------
-- Teacher-confirmed roster import. The client previews and corrects rows;
-- this function validates the WHOLE batch and commits it atomically.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_commit_student_import(
  p_class_id uuid,
  p_rows jsonb,
  p_file_name text default '',
  p_kind text default 'students_xlsx'
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_institution uuid;
  v_row jsonb;
  v_class_id uuid;
  v_first_class uuid;
  v_number text;
  v_email text;
  v_year integer;
  v_student uuid;
  v_count integer := 0;
  v_uuid_pattern text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_kind public.import_kind := case
    when p_kind = 'students_csv' then 'students_csv'::public.import_kind
    else 'students_xlsx'::public.import_kind
  end;
begin
  if not public.fn_workspace_can_manage() then
    raise exception 'Only teachers or administrators can import students' using errcode = '42501';
  end if;
  v_institution := public.fn_workspace_institution_id();
  if v_institution is null then
    raise exception 'Profile is not linked to an institution' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array'
     or (case when jsonb_typeof(p_rows) = 'array' then jsonb_array_length(p_rows) else 0 end)
        not between 1 and 500 then
    raise exception 'A batch must contain between 1 and 500 rows' using errcode = '22023';
  end if;

  -- Validate every row before the first write: no partial imports.
  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    if coalesce(v_row ->> 'class_id', '') ~ v_uuid_pattern then
      v_class_id := (v_row ->> 'class_id')::uuid;
    else
      v_class_id := p_class_id;
    end if;
    if not public.fn_workspace_owns_class(v_class_id, v_institution) then
      raise exception 'One or more rows reference a class that is not editable' using errcode = '42501';
    end if;
    if v_first_class is null then
      v_first_class := v_class_id;
    end if;

    v_number := upper(btrim(coalesce(v_row ->> 'student_number', '')));
    v_email := lower(btrim(coalesce(v_row ->> 'email', '')));
    if v_number = '' or v_email = '' or position('@' in v_email) = 0
       or btrim(coalesce(v_row ->> 'first_name', '')) = ''
       or btrim(coalesce(v_row ->> 'last_name', '')) = '' then
      raise exception 'One or more imported rows are missing required fields' using errcode = '22023';
    end if;

    if coalesce(v_row ->> 'year_level', '') ~ '^[0-9]+$' then
      v_year := (v_row ->> 'year_level')::integer;
    else
      v_year := 1;
    end if;
    if v_year not between 1 and 8 then
      raise exception 'Imported year levels must be between 1 and 8' using errcode = '22023';
    end if;

    if exists (
      select 1 from public.students s
        where s.institution_id = v_institution
          and s.deleted_at is null
          and upper(s.student_number) = v_number
    ) then
      raise exception 'Student ID % already exists', v_number using errcode = '23505';
    end if;
    if exists (
      select 1 from public.students s
        where s.institution_id = v_institution
          and s.deleted_at is null
          and lower(s.email) = v_email
    ) then
      raise exception 'Email % already exists', v_email using errcode = '23505';
    end if;
  end loop;

  if (select count(*) from (
    select upper(btrim(value ->> 'student_number')) as val
    from jsonb_array_elements(p_rows)
    group by 1
  ) d) <> jsonb_array_length(p_rows) then
    raise exception 'Duplicate student IDs in the imported batch' using errcode = '23505';
  end if;
  if (select count(*) from (
    select lower(btrim(value ->> 'email')) as val
    from jsonb_array_elements(p_rows)
    group by 1
  ) d) <> jsonb_array_length(p_rows) then
    raise exception 'Duplicate emails in the imported batch' using errcode = '23505';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    if coalesce(v_row ->> 'class_id', '') ~ v_uuid_pattern then
      v_class_id := (v_row ->> 'class_id')::uuid;
    else
      v_class_id := p_class_id;
    end if;
    if coalesce(v_row ->> 'year_level', '') ~ '^[0-9]+$' then
      v_year := (v_row ->> 'year_level')::integer;
    else
      v_year := 1;
    end if;

    insert into public.students (institution_id, student_number, first_name, last_name, email, program, year_level)
    values (
      v_institution,
      upper(btrim(v_row ->> 'student_number')),
      btrim(v_row ->> 'first_name'),
      btrim(v_row ->> 'last_name'),
      lower(btrim(v_row ->> 'email')),
      btrim(coalesce(v_row ->> 'program', 'Undeclared')),
      v_year
    ) returning id into v_student;

    insert into public.enrollments (institution_id, student_id, class_id, status, enrolled_at)
    values (v_institution, v_student, v_class_id, 'active', now());
    v_count := v_count + 1;
  end loop;

  insert into public.import_jobs (
    institution_id, class_id, created_by, kind, status, file_name,
    total_rows, valid_rows, error_rows, summary, completed_at
  ) values (
    v_institution, v_first_class, public.fn_workspace_user_id(), v_kind, 'committed',
    nullif(btrim(coalesce(p_file_name, '')), ''), v_count, v_count, 0,
    jsonb_build_object('teacher_confirmed', true, 'imported', v_count), now()
  );

  perform public.fn_workspace_log(v_institution, 'student.import', 'class', v_first_class,
    jsonb_build_object('imported', v_count, 'confirmed_by', public.fn_workspace_user_id()));
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: clients may call the RPCs, never bypass them on audit tables.
-- ---------------------------------------------------------------------------
revoke all on function public.rpc_workspace_snapshot() from public, anon;
revoke all on function public.rpc_save_class(uuid, text, text, text, text, integer, text, time, time, text[], boolean) from public, anon;
revoke all on function public.rpc_delete_class(uuid) from public, anon;
revoke all on function public.rpc_save_module(uuid, text, text, text, text, uuid[], boolean) from public, anon;
revoke all on function public.rpc_delete_module(uuid) from public, anon;
revoke all on function public.rpc_upsert_student(uuid, text, text, text, text, text, integer, uuid) from public, anon;
revoke all on function public.rpc_delete_student(uuid) from public, anon;
revoke all on function public.rpc_commit_student_import(uuid, jsonb, text, text) from public, anon;

grant execute on function public.rpc_workspace_snapshot() to authenticated;
grant execute on function public.rpc_save_class(uuid, text, text, text, text, integer, text, time, time, text[], boolean) to authenticated;
grant execute on function public.rpc_delete_class(uuid) to authenticated;
grant execute on function public.rpc_save_module(uuid, text, text, text, text, uuid[], boolean) to authenticated;
grant execute on function public.rpc_delete_module(uuid) to authenticated;
grant execute on function public.rpc_upsert_student(uuid, text, text, text, text, text, integer, uuid) to authenticated;
grant execute on function public.rpc_delete_student(uuid) to authenticated;
grant execute on function public.rpc_commit_student_import(uuid, jsonb, text, text) to authenticated;
