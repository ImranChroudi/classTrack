-- ============================================================================
-- ClassTrack v2 — full schema, views, RPCs and row-level security
-- ----------------------------------------------------------------------------
-- This migration is intentionally a clean reset: it replaces the previous
-- ClassTrack schema. Run it once on a fresh Supabase project, then run
-- supabase/seed.sql.
--
-- Authentication: Clerk is the identity provider. Supabase's native Clerk
-- integration forwards the Clerk JWT to PostgREST, so auth.jwt() ->> 'sub'
-- is the Clerk user id. Profiles are linked through profiles.clerk_id.
-- ============================================================================

drop schema if exists public cascade;
create schema public;

grant usage on schema public to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null,
  city text,
  country text not null default 'Morocco',
  academic_year text,
  email text,
  phone text,
  address text,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  clerk_id text unique,
  role text not null default 'student' check (role in ('teacher', 'admin', 'student')),
  full_name text not null,
  email text not null,
  avatar_url text,
  phone text,
  department text,
  title text,
  status text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_institution_idx on public.profiles (institution_id);
create index profiles_role_idx on public.profiles (role);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null,
  name text not null,
  code text not null,
  level text,
  department text,
  academic_year text,
  room text,
  color text not null default 'indigo',
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, code)
);

create index classes_teacher_idx on public.classes (teacher_id);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null,
  name text not null,
  code text not null,
  credits integer not null default 0,
  hours integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, code)
);

create index modules_class_idx on public.modules (class_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  email text not null,
  student_number text not null,
  program text,
  level text,
  phone text,
  status text not null default 'active' check (status in ('active', 'suspended', 'graduated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_number)
);

create unique index students_email_key on public.students (lower(email));
create index students_class_idx on public.students (class_id);
create index students_profile_idx on public.students (profile_id);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  room text,
  notes text,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled', 'postponed')),
  attendance_taken boolean not null default false,
  cancelled_reason text,
  reschedule_reason text,
  postpone_reason text,
  original_starts_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index sessions_class_idx on public.sessions (class_id, starts_at);
create index sessions_teacher_idx on public.sessions (teacher_id, starts_at);
create index sessions_module_idx on public.sessions (module_id);
create index sessions_status_idx on public.sessions (status);

-- A teacher (or a class) cannot be booked twice at the same time. Cancelled
-- sessions are ignored. This mirrors the check in the app and also protects
-- imports and direct API writes.
create or replace function public.guard_session_conflict()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' then
    return new;
  end if;
  if exists (
    select 1
    from public.sessions s
    where s.id <> new.id
      and s.status <> 'cancelled'
      and (s.teacher_id = new.teacher_id or s.class_id = new.class_id)
      and s.starts_at < new.ends_at
      and s.ends_at > new.starts_at
  ) then
    raise exception 'This time slot conflicts with another session. Choose a different time.'
      using errcode = '23P01';
  end if;
  return new;
end;
$$;

create trigger sessions_conflict_guard
before insert or update of starts_at, ends_at, class_id, teacher_id, status
on public.sessions
for each row execute function public.guard_session_conflict();

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  minutes_late integer not null default 0 check (minutes_late >= 0),
  note text,
  method text not null default 'manual' check (method in ('manual', 'qr', 'face')),
  marked_by uuid references public.profiles(id) on delete set null,
  marked_at timestamptz not null default now(),
  unique (session_id, student_id)
);

create index attendance_session_idx on public.attendance (session_id);
create index attendance_student_idx on public.attendance (student_id);

create table public.attendance_tokens (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  code text not null unique,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  active boolean not null default true
);

create index attendance_tokens_session_idx on public.attendance_tokens (session_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null default 'system' check (kind in ('schedule', 'attendance', 'teacher', 'alert', 'report', 'system')),
  title text not null,
  body text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_log_institution_idx on public.activity_log (institution_id, created_at desc);

create table public.institution_settings (
  institution_id uuid primary key references public.institutions(id) on delete cascade,
  attendance_threshold integer not null default 75 check (attendance_threshold between 0 and 100),
  late_after_minutes integer not null default 10 check (late_after_minutes between 0 and 180),
  qr_rotation_minutes integer not null default 10 check (qr_rotation_minutes between 1 and 120),
  face_recognition_enabled boolean not null default false,
  email_alerts boolean not null default true,
  weekly_digest boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- updated_at trigger
-- ----------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger institutions_touch before update on public.institutions for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger classes_touch before update on public.classes for each row execute function public.touch_updated_at();
create trigger modules_touch before update on public.modules for each row execute function public.touch_updated_at();
create trigger students_touch before update on public.students for each row execute function public.touch_updated_at();
create trigger sessions_touch before update on public.sessions for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- Identity helpers (Clerk subject -> local profile)
-- ----------------------------------------------------------------------------

create or replace function public.ct_clerk_id()
returns text
language sql
stable
as $$
  select nullif(auth.jwt() ->> 'sub', '');
$$;

create or replace function public.ct_current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profiles where clerk_id = public.ct_clerk_id() limit 1;
$$;

create or replace function public.ct_current_institution_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select institution_id from public.profiles where id = public.ct_current_profile_id();
$$;

create or replace function public.ct_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = public.ct_current_profile_id() and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.ct_can_access_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.classes c
    where c.id = p_class_id
      and (
        public.ct_is_admin()
        or c.teacher_id = public.ct_current_profile_id()
        or exists (
          select 1 from public.students s
          where s.class_id = c.id and s.profile_id = public.ct_current_profile_id()
        )
      )
  );
$$;

create or replace function public.ct_can_access_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.sessions s
    where s.id = p_session_id
      and (
        public.ct_is_admin()
        or s.teacher_id = public.ct_current_profile_id()
        or exists (
          select 1 from public.students st
          where st.class_id = s.class_id and st.profile_id = public.ct_current_profile_id()
        )
      )
  );
$$;

create or replace function public.ct_can_access_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.students st
    join public.classes c on c.id = st.class_id
    where st.id = p_student_id
      and (
        public.ct_is_admin()
        or c.teacher_id = public.ct_current_profile_id()
        or st.profile_id = public.ct_current_profile_id()
      )
  );
$$;

grant execute on function public.ct_clerk_id() to authenticated, anon;
grant execute on function public.ct_current_profile_id() to authenticated, anon;
grant execute on function public.ct_current_institution_id() to authenticated, anon;
grant execute on function public.ct_is_admin() to authenticated, anon;
grant execute on function public.ct_can_access_class(uuid) to authenticated, anon;
grant execute on function public.ct_can_access_session(uuid) to authenticated, anon;
grant execute on function public.ct_can_access_student(uuid) to authenticated, anon;

-- ----------------------------------------------------------------------------
-- Guard: only administrators may change a profile's role, status or institution
-- ----------------------------------------------------------------------------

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

create trigger profiles_guard before update on public.profiles
for each row execute function public.guard_profile_update();

-- ----------------------------------------------------------------------------
-- Attendance helpers
-- ----------------------------------------------------------------------------

create or replace function public.ct_attendance_stats(p_session_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'present', count(*) filter (where a.status = 'present'),
    'absent', count(*) filter (where a.status = 'absent'),
    'late', count(*) filter (where a.status = 'late'),
    'excused', count(*) filter (where a.status = 'excused'),
    'total', count(a.id),
    'rate', case
      when count(a.id) = 0 then 0
      else round(100.0 * count(*) filter (where a.status in ('present', 'late', 'excused')) / count(a.id))
    end
  )
  from public.attendance a
  where a.session_id = any(coalesce(p_session_ids, '{}'::uuid[]));
$$;

create or replace function public.ct_week_trend(p_session_ids uuid[], p_weeks integer default 8)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'label', to_char(w.week_start, 'DD Mon'),
        'week', to_char(w.week_start, 'YYYY-MM-DD'),
        'rate', (s.stats ->> 'rate')::int,
        'present', ((s.stats ->> 'present')::int + (s.stats ->> 'late')::int + (s.stats ->> 'excused')::int),
        'absent', (s.stats ->> 'absent')::int,
        'total', (s.stats ->> 'total')::int,
        'sessions', s.session_count
      )
      order by w.week_start
    ) filter (
      where w.week_start < date_trunc('week', now())
        or (s.stats ->> 'total')::int > 0
    ),
    '[]'::jsonb
  )
  from generate_series(
    date_trunc('week', now()) - ((greatest(p_weeks, 1) - 1) * interval '1 week'),
    date_trunc('week', now()),
    interval '1 week'
  ) as w(week_start)
  cross join lateral (
    select
      public.ct_attendance_stats(
        array(
          select id from public.sessions
          where id = any(coalesce(p_session_ids, '{}'::uuid[]))
            and starts_at >= w.week_start
            and starts_at < w.week_start + interval '7 days'
        )
      ) as stats,
      (
        select count(*) from public.sessions
        where id = any(coalesce(p_session_ids, '{}'::uuid[]))
          and starts_at >= w.week_start
          and starts_at < w.week_start + interval '7 days'
      ) as session_count
  ) s;
$$;

grant execute on function public.ct_attendance_stats(uuid[]) to authenticated;
grant execute on function public.ct_week_trend(uuid[], integer) to authenticated;

-- ----------------------------------------------------------------------------
-- Read models
-- ----------------------------------------------------------------------------

create or replace view public.class_overview
with (security_invoker = true)
as
select
  c.id,
  c.institution_id,
  c.teacher_id,
  c.name,
  c.code,
  c.level,
  c.department,
  c.academic_year,
  c.room,
  c.color,
  c.status,
  c.created_at,
  c.updated_at,
  p.full_name as teacher_name,
  (select count(*) from public.students s where s.class_id = c.id) as students_count,
  (select count(*) from public.modules m where m.class_id = c.id) as modules_count,
  (select count(*) from public.sessions ss where ss.class_id = c.id) as sessions_count,
  (select count(*) from public.sessions ss where ss.class_id = c.id and ss.status = 'completed') as completed_sessions,
  coalesce((
    select public.ct_attendance_stats(array_agg(ss.id)) ->> 'rate'
    from public.sessions ss
    where ss.class_id = c.id and ss.status = 'completed'
  ), '0')::int as attendance_rate,
  coalesce((
    select public.ct_attendance_stats(array_agg(ss.id)) ->> 'absent'
    from public.sessions ss
    where ss.class_id = c.id and ss.status = 'completed'
  ), '0')::int as absent,
  coalesce((
    select public.ct_attendance_stats(array_agg(ss.id)) ->> 'late'
    from public.sessions ss
    where ss.class_id = c.id and ss.status = 'completed'
  ), '0')::int as late,
  (
    select count(*)
    from public.students st
    where st.class_id = c.id
      and (
        select count(*)
        from public.attendance a
        join public.sessions ss on ss.id = a.session_id
        where a.student_id = st.id and ss.status = 'completed'
      ) >= 3
      and (
        select coalesce(public.ct_attendance_stats(array_agg(a.session_id)) ->> 'rate', '0')::int
        from public.attendance a
        join public.sessions ss on ss.id = a.session_id
        where a.student_id = st.id and ss.status = 'completed'
      ) < 75
  ) as at_risk
from public.classes c
left join public.profiles p on p.id = c.teacher_id;

create or replace view public.module_overview
with (security_invoker = true)
as
select
  m.id,
  m.institution_id,
  m.class_id,
  m.teacher_id,
  m.name,
  m.code,
  m.credits,
  m.hours,
  m.created_at,
  m.updated_at,
  c.name as class_name,
  c.code as class_code,
  p.full_name as teacher_name
from public.modules m
join public.classes c on c.id = m.class_id
left join public.profiles p on p.id = m.teacher_id;

create or replace view public.student_overview
with (security_invoker = true)
as
select
  st.id,
  st.institution_id,
  st.class_id,
  st.profile_id,
  st.full_name,
  st.email,
  st.student_number,
  st.program,
  st.level,
  st.phone,
  st.status,
  st.created_at,
  st.updated_at,
  c.name as class_name,
  c.code as class_code,
  coalesce(agg.total, 0) as sessions_count,
  coalesce(agg.present, 0) as present,
  coalesce(agg.absent, 0) as absent,
  coalesce(agg.late, 0) as late,
  coalesce(agg.excused, 0) as excused,
  case
    when coalesce(agg.total, 0) = 0 then 0
    else round(100.0 * (agg.present + agg.late + agg.excused) / agg.total)
  end as attendance_rate
from public.students st
join public.classes c on c.id = st.class_id
left join lateral (
  select
    count(*) as total,
    count(*) filter (where a.status = 'present') as present,
    count(*) filter (where a.status = 'absent') as absent,
    count(*) filter (where a.status = 'late') as late,
    count(*) filter (where a.status = 'excused') as excused
  from public.attendance a
  join public.sessions ss on ss.id = a.session_id
  where a.student_id = st.id
    and ss.status = 'completed'
    and ss.starts_at >= now() - interval '90 days'
) agg on true;

create or replace view public.session_overview
with (security_invoker = true)
as
select
  s.id,
  s.institution_id,
  s.class_id,
  s.module_id,
  s.teacher_id,
  s.starts_at,
  s.ends_at,
  s.room,
  s.notes,
  s.status,
  s.attendance_taken,
  s.cancelled_reason,
  s.reschedule_reason,
  s.postpone_reason,
  s.original_starts_at,
  s.created_at,
  s.updated_at,
  c.name as class_name,
  c.code as class_code,
  c.color as class_color,
  m.name as module_name,
  m.code as module_code,
  p.full_name as teacher_name,
  coalesce(agg.present, 0) as present,
  coalesce(agg.absent, 0) as absent,
  coalesce(agg.late, 0) as late,
  coalesce(agg.excused, 0) as excused,
  coalesce(agg.total, 0) as marked,
  coalesce(nullif(agg.total, 0), (select count(*) from public.students st where st.class_id = s.class_id and st.status = 'active')) as total,
  case
    when coalesce(agg.total, 0) = 0 then 0
    else round(100.0 * (agg.present + agg.late + agg.excused) / agg.total)
  end as attendance_rate,
  coalesce(agg.total, 0) > 0 as has_attendance
from public.sessions s
join public.classes c on c.id = s.class_id
join public.modules m on m.id = s.module_id
left join public.profiles p on p.id = s.teacher_id
left join lateral (
  select
    count(*) as total,
    count(*) filter (where a.status = 'present') as present,
    count(*) filter (where a.status = 'absent') as absent,
    count(*) filter (where a.status = 'late') as late,
    count(*) filter (where a.status = 'excused') as excused
  from public.attendance a
  where a.session_id = s.id
) agg on true;

create or replace view public.teacher_overview
with (security_invoker = true)
as
select
  p.id,
  p.institution_id,
  p.clerk_id,
  p.role,
  p.full_name,
  p.email,
  p.avatar_url,
  p.phone,
  p.department,
  p.title,
  p.status,
  p.preferences,
  p.created_at,
  p.updated_at,
  coalesce(stats.classes, 0) as classes,
  coalesce(stats.students, 0) as students,
  coalesce(stats.sessions, 0) as sessions,
  coalesce(stats.rate, 0) as rate,
  coalesce(stats.absences, 0) as absences
from public.profiles p
left join lateral (
  select
    (select count(*) from public.classes c where c.teacher_id = p.id and c.status = 'active') as classes,
    (
      select count(*)
      from public.students st
      join public.classes c on c.id = st.class_id
      where c.teacher_id = p.id and c.status = 'active'
    ) as students,
    (select count(*) from public.sessions s where s.teacher_id = p.id and s.status = 'completed' and s.starts_at >= now() - interval '45 days') as sessions,
    coalesce((
      select public.ct_attendance_stats(array_agg(s.id)) ->> 'rate'
      from public.sessions s
      where s.teacher_id = p.id and s.status = 'completed' and s.starts_at >= now() - interval '45 days'
    ), '0')::int as rate,
    coalesce((
      select public.ct_attendance_stats(array_agg(s.id)) ->> 'absent'
      from public.sessions s
      where s.teacher_id = p.id and s.status = 'completed' and s.starts_at >= now() - interval '45 days'
    ), '0')::int as absences
) stats on true
where p.role = 'teacher';

grant select on public.class_overview to authenticated;
grant select on public.module_overview to authenticated;
grant select on public.student_overview to authenticated;
grant select on public.session_overview to authenticated;
grant select on public.teacher_overview to authenticated;

-- ----------------------------------------------------------------------------
-- Row-level security
-- ----------------------------------------------------------------------------

alter table public.institutions enable row level security;
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.modules enable row level security;
alter table public.students enable row level security;
alter table public.sessions enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_tokens enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_log enable row level security;
alter table public.institution_settings enable row level security;

create policy institutions_select on public.institutions
  for select to authenticated
  using (id = public.ct_current_institution_id());

create policy institutions_update on public.institutions
  for update to authenticated
  using (id = public.ct_current_institution_id() and public.ct_is_admin())
  with check (id = public.ct_current_institution_id() and public.ct_is_admin());

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = public.ct_current_profile_id()
    or public.ct_is_admin()
    or (
      role = 'teacher'
      and institution_id = public.ct_current_institution_id()
    )
  );

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (public.ct_is_admin() and institution_id = public.ct_current_institution_id());

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = public.ct_current_profile_id() or public.ct_is_admin())
  with check (id = public.ct_current_profile_id() or public.ct_is_admin());

create policy classes_select on public.classes
  for select to authenticated
  using (public.ct_can_access_class(id));

create policy classes_insert on public.classes
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  );

create policy classes_update on public.classes
  for update to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  with check (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

create policy classes_delete on public.classes
  for delete to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

create policy modules_select on public.modules
  for select to authenticated
  using (public.ct_can_access_class(class_id));

create policy modules_insert on public.modules
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and public.ct_can_access_class(class_id)
    and (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  );

create policy modules_update on public.modules
  for update to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  with check (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

create policy modules_delete on public.modules
  for delete to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

create policy students_select on public.students
  for select to authenticated
  using (public.ct_can_access_student(id));

create policy students_insert on public.students
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and public.ct_can_access_class(class_id)
  );

create policy students_update on public.students
  for update to authenticated
  using (public.ct_can_access_student(id))
  with check (public.ct_can_access_student(id));

create policy students_delete on public.students
  for delete to authenticated
  using (public.ct_can_access_student(id));

create policy sessions_select on public.sessions
  for select to authenticated
  using (public.ct_can_access_session(id));

create policy sessions_insert on public.sessions
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and public.ct_can_access_class(class_id)
    and (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  );

create policy sessions_update on public.sessions
  for update to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  with check (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

create policy sessions_delete on public.sessions
  for delete to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

create policy attendance_select on public.attendance
  for select to authenticated
  using (
    public.ct_can_access_session(session_id)
    or exists (
      select 1 from public.students st
      where st.id = attendance.student_id and st.profile_id = public.ct_current_profile_id()
    )
  );

create policy attendance_insert on public.attendance
  for insert to authenticated
  with check (public.ct_can_access_session(session_id));

create policy attendance_update on public.attendance
  for update to authenticated
  using (public.ct_can_access_session(session_id))
  with check (public.ct_can_access_session(session_id));

create policy attendance_delete on public.attendance
  for delete to authenticated
  using (public.ct_can_access_session(session_id));

create policy attendance_tokens_select on public.attendance_tokens
  for select to authenticated
  using (public.ct_can_access_session(session_id));

create policy notifications_select on public.notifications
  for select to authenticated
  using (user_id = public.ct_current_profile_id());

create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = public.ct_current_profile_id())
  with check (user_id = public.ct_current_profile_id());

create policy notifications_delete on public.notifications
  for delete to authenticated
  using (user_id = public.ct_current_profile_id());

create policy activity_select on public.activity_log
  for select to authenticated
  using (institution_id = public.ct_current_institution_id());

create policy institution_settings_select on public.institution_settings
  for select to authenticated
  using (institution_id = public.ct_current_institution_id());

create policy institution_settings_write on public.institution_settings
  for all to authenticated
  using (institution_id = public.ct_current_institution_id() and public.ct_is_admin())
  with check (institution_id = public.ct_current_institution_id() and public.ct_is_admin());

-- ----------------------------------------------------------------------------
-- Authentication RPCs
-- ----------------------------------------------------------------------------

create or replace function public.app_health()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ok', true,
    'mode', 'cloud',
    'version', '2.0',
    'time', now()
  );
$$;

create or replace function public.get_my_profile()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_institution public.institutions%rowtype;
begin
  select * into v_profile
  from public.profiles
  where clerk_id = public.ct_clerk_id()
     or (
       clerk_id is null
       and nullif(auth.jwt() ->> 'email', '') is not null
       and lower(email) = lower(auth.jwt() ->> 'email')
     )
  order by (clerk_id = public.ct_clerk_id()) desc
  limit 1;

  if v_profile.id is not null then
    select * into v_institution from public.institutions where id = v_profile.institution_id;
  else
    select * into v_institution from public.institutions order by created_at limit 1;
  end if;

  return jsonb_build_object(
    'profile', case when v_profile.id is null then null else to_jsonb(v_profile) end,
    'institution', case when v_institution.id is null then null else to_jsonb(v_institution) end,
    'mode', 'cloud'
  );
end;
$$;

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

grant execute on function public.app_health() to authenticated, anon;
grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.sync_profile(text, text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Dashboard RPCs
-- ----------------------------------------------------------------------------

create or replace function public.teacher_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_institution public.institutions%rowtype;
  v_classes jsonb;
  v_current jsonb;
  v_next jsonb;
  v_today jsonb;
  v_sessions uuid[];
  v_stats jsonb;
  v_trend jsonb;
  v_at_risk jsonb;
  v_notifications jsonb;
  v_unread int;
  v_activity jsonb;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  if v_profile.id is null then
    raise exception 'Profile not found.' using errcode = 'P0001';
  end if;
  select * into v_institution from public.institutions where id = v_profile.institution_id;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.code), '[]'::jsonb)
  into v_classes
  from public.class_overview c
  where c.teacher_id = v_profile.id;

  select to_jsonb(s) into v_current
  from public.session_overview s
  where s.teacher_id = v_profile.id
    and s.status = 'scheduled'
    and s.starts_at <= now() + interval '15 minutes'
    and s.ends_at >= now()
  order by s.starts_at
  limit 1;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_at), '[]'::jsonb)
  into v_next
  from (
    select * from public.session_overview s
    where s.teacher_id = v_profile.id
      and s.starts_at > now()
      and s.status <> 'cancelled'
    order by s.starts_at
    limit 6
  ) s;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_at), '[]'::jsonb)
  into v_today
  from public.session_overview s
  where s.teacher_id = v_profile.id
    and s.status <> 'cancelled'
    and (s.starts_at at time zone 'Africa/Casablanca')::date = (now() at time zone 'Africa/Casablanca')::date;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_sessions
  from public.sessions
  where teacher_id = v_profile.id
    and status = 'completed'
    and starts_at >= now() - interval '30 days';

  v_stats := jsonb_build_object(
    'attendance_rate', coalesce((public.ct_attendance_stats(v_sessions) ->> 'rate')::int, 0),
    'students', (
      select count(*) from public.students st
      join public.classes c on c.id = st.class_id
      where c.teacher_id = v_profile.id and st.status = 'active'
    ),
    'classes', (select count(*) from public.classes c where c.teacher_id = v_profile.id and c.status = 'active'),
    'sessions_week', (
      select count(*) from public.sessions s
      where s.teacher_id = v_profile.id
        and s.starts_at >= date_trunc('week', now())
        and s.starts_at < date_trunc('week', now()) + interval '7 days'
    ),
    'absences', coalesce((public.ct_attendance_stats(v_sessions) ->> 'absent')::int, 0),
    'late', coalesce((public.ct_attendance_stats(v_sessions) ->> 'late')::int, 0),
    'at_risk', (
      select count(*) from public.student_overview so
      join public.classes c on c.id = so.class_id
      where c.teacher_id = v_profile.id and so.sessions_count >= 3 and so.attendance_rate < 75
    ),
    'present', coalesce((public.ct_attendance_stats(v_sessions) ->> 'present')::int, 0),
    'marked', coalesce((public.ct_attendance_stats(v_sessions) ->> 'total')::int, 0)
  );

  v_trend := public.ct_week_trend(
    array(
      select id from public.sessions
      where teacher_id = v_profile.id and status = 'completed'
        and starts_at >= date_trunc('week', now()) - interval '7 weeks'
    ),
    8
  );

  select coalesce(jsonb_agg(row order by rate asc), '[]'::jsonb)
  into v_at_risk
  from (
    select jsonb_build_object(
      'id', so.id,
      'full_name', so.full_name,
      'student_number', so.student_number,
      'class_code', so.class_code,
      'rate', so.attendance_rate,
      'absences', so.absent
    ) as row,
    so.attendance_rate as rate
    from public.student_overview so
    join public.classes c on c.id = so.class_id
    where c.teacher_id = v_profile.id
      and so.sessions_count >= 3
      and so.attendance_rate < 75
    order by so.attendance_rate
    limit 5
  ) t;

  select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
  into v_notifications
  from (
    select * from public.notifications
    where user_id = v_profile.id
    order by created_at desc
    limit 5
  ) n;

  select count(*) into v_unread
  from public.notifications
  where user_id = v_profile.id and read_at is null;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb)
  into v_activity
  from (
    select al.*, coalesce(p.full_name, 'System') as actor_name
    from public.activity_log al
    left join public.profiles p on p.id = al.actor_id
    where al.institution_id = v_profile.institution_id
    order by al.created_at desc
    limit 6
  ) a;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'institution', to_jsonb(v_institution),
    'classes', v_classes,
    'current_session', v_current,
    'next_sessions', v_next,
    'today', v_today,
    'stats', v_stats,
    'trend', v_trend,
    'at_risk', v_at_risk,
    'notifications', v_notifications,
    'unread', v_unread,
    'activity', v_activity
  );
end;
$$;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_institution public.institutions%rowtype;
  v_sessions uuid[];
  v_stats jsonb;
  v_trend jsonb;
  v_departments jsonb;
  v_teachers jsonb;
  v_classes jsonb;
  v_at_risk jsonb;
  v_recent jsonb;
  v_activity jsonb;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  if v_profile.id is null or v_profile.role <> 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  select * into v_institution from public.institutions where id = v_profile.institution_id;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_sessions
  from public.sessions
  where institution_id = v_profile.institution_id and status = 'completed';

  v_stats := jsonb_build_object(
    'students', (select count(*) from public.students where institution_id = v_profile.institution_id),
    'teachers', (select count(*) from public.profiles where institution_id = v_profile.institution_id and role = 'teacher'),
    'classes', (select count(*) from public.classes where institution_id = v_profile.institution_id),
    'attendance_rate', coalesce((public.ct_attendance_stats(v_sessions) ->> 'rate')::int, 0),
    'sessions_today', (
      select count(*) from public.sessions
      where institution_id = v_profile.institution_id
        and (starts_at at time zone 'Africa/Casablanca')::date = (now() at time zone 'Africa/Casablanca')::date
    ),
    'at_risk', (
      select count(*) from public.student_overview so
      where so.institution_id = v_profile.institution_id
        and so.sessions_count >= 3
        and so.attendance_rate < 75
    ),
    'absences', coalesce((public.ct_attendance_stats(v_sessions) ->> 'absent')::int, 0),
    'late', coalesce((public.ct_attendance_stats(v_sessions) ->> 'late')::int, 0),
    'sessions', coalesce(array_length(v_sessions, 1), 0)
  );

  v_trend := public.ct_week_trend(
    array(
      select id from public.sessions
      where institution_id = v_profile.institution_id and status = 'completed'
        and starts_at >= date_trunc('week', now()) - interval '7 weeks'
    ),
    8
  );

  select coalesce(jsonb_agg(row order by sessions desc), '[]'::jsonb)
  into v_departments
  from (
    select jsonb_build_object(
      'name', coalesce(c.department, 'Non classé'),
      'classes', count(distinct c.id),
      'students', count(distinct st.id),
      'sessions', count(distinct s.id),
      'present', count(a.id) filter (where a.status = 'present'),
      'absent', count(a.id) filter (where a.status = 'absent'),
      'late', count(a.id) filter (where a.status = 'late'),
      'excused', count(a.id) filter (where a.status = 'excused'),
      'total', count(a.id),
      'rate', case when count(a.id) = 0 then 0 else round(100.0 * count(a.id) filter (where a.status in ('present', 'late', 'excused')) / count(a.id)) end
    ) as row,
    count(a.id) as sessions
    from public.classes c
    left join public.students st on st.class_id = c.id
    left join public.sessions s on s.class_id = c.id and s.status = 'completed'
    left join public.attendance a on a.session_id = s.id
    where c.institution_id = v_profile.institution_id
    group by coalesce(c.department, 'Non classé')
  ) t;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.rate desc), '[]'::jsonb)
  into v_teachers
  from public.teacher_overview t
  where t.institution_id = v_profile.institution_id;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.code), '[]'::jsonb)
  into v_classes
  from public.class_overview c
  where c.institution_id = v_profile.institution_id;

  select coalesce(jsonb_agg(row order by rate asc), '[]'::jsonb)
  into v_at_risk
  from (
    select jsonb_build_object(
      'id', so.id,
      'full_name', so.full_name,
      'class_code', so.class_code,
      'rate', so.attendance_rate,
      'absences', so.absent
    ) as row,
    so.attendance_rate as rate
    from public.student_overview so
    where so.institution_id = v_profile.institution_id
      and so.sessions_count >= 3
      and so.attendance_rate < 75
    order by so.attendance_rate
    limit 6
  ) t;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_at desc), '[]'::jsonb)
  into v_recent
  from (
    select * from public.session_overview
    where institution_id = v_profile.institution_id and status <> 'scheduled'
    order by starts_at desc
    limit 5
  ) s;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb)
  into v_activity
  from (
    select al.*, coalesce(p.full_name, 'System') as actor_name
    from public.activity_log al
    left join public.profiles p on p.id = al.actor_id
    where al.institution_id = v_profile.institution_id
    order by al.created_at desc
    limit 6
  ) a;

  return jsonb_build_object(
    'institution', to_jsonb(v_institution),
    'stats', v_stats,
    'trend', v_trend,
    'departments', v_departments,
    'teachers', v_teachers,
    'classes', v_classes,
    'at_risk', v_at_risk,
    'recent_sessions', v_recent,
    'activity', v_activity
  );
end;
$$;

create or replace function public.student_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_student public.students%rowtype;
  v_institution public.institutions%rowtype;
  v_class public.classes%rowtype;
  v_history jsonb;
  v_stats jsonb;
  v_modules jsonb;
  v_upcoming jsonb;
  v_notifications jsonb;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  if v_profile.id is null then
    raise exception 'Profile not found.' using errcode = 'P0001';
  end if;

  select * into v_student from public.students
  where profile_id = v_profile.id or lower(email) = lower(v_profile.email)
  order by (profile_id = v_profile.id) desc
  limit 1;

  if v_student.id is null then
    raise exception 'No student record is linked to this account yet.' using errcode = 'P0001';
  end if;

  select * into v_institution from public.institutions where id = v_student.institution_id;
  select * into v_class from public.classes where id = v_student.class_id;

  select coalesce(jsonb_agg(to_jsonb(h) order by h.starts_at desc), '[]'::jsonb)
  into v_history
  from (
    select
      a.id,
      a.session_id,
      m.name as module_name,
      m.code as module_code,
      p.full_name as teacher_name,
      s.starts_at,
      a.status,
      a.minutes_late,
      a.note,
      a.method
    from public.attendance a
    join public.sessions s on s.id = a.session_id
    join public.modules m on m.id = s.module_id
    left join public.profiles p on p.id = s.teacher_id
    where a.student_id = v_student.id
    order by s.starts_at desc
    limit 60
  ) h;

  v_stats := jsonb_build_object(
    'rate', case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where a.status in ('present', 'late', 'excused')) / count(*)) end,
    'present', count(*) filter (where a.status = 'present'),
    'absent', count(*) filter (where a.status = 'absent'),
    'late', count(*) filter (where a.status = 'late'),
    'excused', count(*) filter (where a.status = 'excused'),
    'sessions', count(*)
  )
  from public.attendance a
  where a.student_id = v_student.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'name', m.name,
    'code', m.code,
    'rate', case when coalesce(x.total, 0) = 0 then 0 else round(100.0 * (x.present + x.late + x.excused) / x.total) end,
    'total', coalesce(x.total, 0),
    'absent', coalesce(x.absent, 0),
    'late', coalesce(x.late, 0)
  ) order by m.name), '[]'::jsonb)
  into v_modules
  from public.modules m
  left join lateral (
    select
      count(*) as total,
      count(*) filter (where a.status = 'present') as present,
      count(*) filter (where a.status = 'absent') as absent,
      count(*) filter (where a.status = 'late') as late,
      count(*) filter (where a.status = 'excused') as excused
    from public.attendance a
    join public.sessions s on s.id = a.session_id
    where a.student_id = v_student.id and s.module_id = m.id
  ) x on true
  where m.class_id = v_student.class_id;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_at), '[]'::jsonb)
  into v_upcoming
  from (
    select * from public.session_overview
    where class_id = v_student.class_id
      and starts_at > now()
      and status = 'scheduled'
    order by starts_at
    limit 5
  ) s;

  select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
  into v_notifications
  from (
    select * from public.notifications
    where user_id = v_profile.id
    order by created_at desc
    limit 5
  ) n;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'institution', to_jsonb(v_institution),
    'student', jsonb_build_object(
      'id', v_student.id,
      'full_name', v_student.full_name,
      'student_number', v_student.student_number,
      'email', v_student.email,
      'program', v_student.program,
      'level', v_student.level,
      'status', v_student.status,
      'created_at', v_student.created_at,
      'class_name', v_class.name,
      'class_code', v_class.code
    ),
    'class', (select to_jsonb(c) from public.class_overview c where c.id = v_student.class_id),
    'stats', v_stats,
    'history', v_history,
    'by_module', v_modules,
    'upcoming', v_upcoming,
    'notifications', v_notifications
  );
end;
$$;

create or replace function public.class_detail(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_class public.classes%rowtype;
  v_sessions uuid[];
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_class from public.classes where id = p_class_id;
  if v_class.id is null then
    raise exception 'Class not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_class.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this class.' using errcode = '42501';
  end if;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_sessions
  from public.sessions
  where class_id = p_class_id and status = 'completed';

  return jsonb_build_object(
    'klass', (select to_jsonb(c) from public.class_overview c where c.id = p_class_id),
    'modules', coalesce((select jsonb_agg(to_jsonb(m) order by m.name) from public.module_overview m where m.class_id = p_class_id), '[]'::jsonb),
    'roster', coalesce((select jsonb_agg(to_jsonb(s) order by s.full_name) from public.student_overview s where s.class_id = p_class_id), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.starts_at desc)
      from (
        select * from public.session_overview
        where class_id = p_class_id
        order by starts_at desc
        limit 12
      ) s
    ), '[]'::jsonb),
    'trend', public.ct_week_trend(v_sessions, 8)
  );
end;
$$;

create or replace function public.student_detail(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_student public.students%rowtype;
  v_history jsonb;
begin
  select * into v_student from public.students where id = p_student_id;
  if v_student.id is null then
    raise exception 'Student not found.' using errcode = 'P0001';
  end if;
  if not public.ct_can_access_student(p_student_id) then
    raise exception 'You do not have access to this student.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(h) order by h.starts_at desc), '[]'::jsonb)
  into v_history
  from (
    select
      a.*,
      m.name as module_name,
      s.starts_at,
      p.full_name as teacher_name
    from public.attendance a
    join public.sessions s on s.id = a.session_id
    join public.modules m on m.id = s.module_id
    left join public.profiles p on p.id = s.teacher_id
    where a.student_id = p_student_id
    order by s.starts_at desc
  ) h;

  return jsonb_build_object(
    'student', (select to_jsonb(s) from public.student_overview s where s.id = p_student_id),
    'history', v_history
  );
end;
$$;

grant execute on function public.teacher_dashboard() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.student_dashboard() to authenticated;
grant execute on function public.class_detail(uuid) to authenticated;
grant execute on function public.student_detail(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Attendance RPCs
-- ----------------------------------------------------------------------------

create or replace function public.session_attendance(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_session public.sessions%rowtype;
  v_roster jsonb;
begin
  select * into v_session from public.sessions where id = p_session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_session.teacher_id <> public.ct_current_profile_id() then
    raise exception 'You do not have access to this session.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'student_id', st.id,
    'full_name', st.full_name,
    'student_number', st.student_number,
    'email', st.email,
    'avatar_url', p.avatar_url,
    'status', a.status,
    'minutes_late', coalesce(a.minutes_late, 0),
    'note', coalesce(a.note, ''),
    'method', a.method,
    'marked_at', a.marked_at
  ) order by st.full_name), '[]'::jsonb)
  into v_roster
  from public.students st
  left join public.profiles p on p.id = st.profile_id
  left join public.attendance a on a.session_id = p_session_id and a.student_id = st.id
  where st.class_id = v_session.class_id and st.status = 'active';

  return jsonb_build_object(
    'session', (select to_jsonb(s) from public.session_overview s where s.id = p_session_id),
    'roster', v_roster
  );
end;
$$;

create or replace function public.save_attendance(p_session_id uuid, p_records jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_session public.sessions%rowtype;
  v_record jsonb;
  v_student_id uuid;
  v_status text;
  v_saved int := 0;
  v_class_code text;
  v_module_name text;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_session from public.sessions where id = p_session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_session.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this session.' using errcode = '42501';
  end if;

  for v_record in select * from jsonb_array_elements(coalesce(p_records, '[]'::jsonb))
  loop
    v_student_id := (v_record ->> 'student_id')::uuid;
    v_status := v_record ->> 'status';

    if not exists (
      select 1 from public.students
      where id = v_student_id and class_id = v_session.class_id
    ) then
      raise exception 'Student does not belong to this class.' using errcode = '22023';
    end if;

    if v_status is null or v_status = '' then
      delete from public.attendance
      where session_id = p_session_id and student_id = v_student_id;
      continue;
    end if;

    if v_status not in ('present', 'absent', 'late', 'excused') then
      raise exception 'Invalid attendance status.' using errcode = '22023';
    end if;

    insert into public.attendance (
      session_id, student_id, status, minutes_late, note, method, marked_by, marked_at
    ) values (
      p_session_id,
      v_student_id,
      v_status,
      case when v_status = 'late' then greatest(0, coalesce((v_record ->> 'minutes_late')::int, 0)) else 0 end,
      nullif(trim(v_record ->> 'note'), ''),
      coalesce(nullif(v_record ->> 'method', ''), 'manual'),
      v_profile.id,
      now()
    )
    on conflict (session_id, student_id) do update
    set status = excluded.status,
        minutes_late = excluded.minutes_late,
        note = excluded.note,
        method = excluded.method,
        marked_by = excluded.marked_by,
        marked_at = excluded.marked_at;

    v_saved := v_saved + 1;
  end loop;

  update public.sessions
  set attendance_taken = exists (
        select 1 from public.attendance where session_id = p_session_id
      ),
      status = case when ends_at < now() and status = 'scheduled' then 'completed' else status end
  where id = p_session_id;

  select code into v_class_code from public.classes where id = v_session.class_id;
  select name into v_module_name from public.modules where id = v_session.module_id;

  insert into public.activity_log (institution_id, actor_id, action, entity_type, entity_id, meta)
  values (
    v_session.institution_id,
    v_profile.id,
    'attendance.saved',
    'session',
    p_session_id,
    jsonb_build_object('class', v_class_code, 'module', v_module_name, 'saved', v_saved)
  );

  return jsonb_build_object(
    'session', (select to_jsonb(s) from public.session_overview s where s.id = p_session_id),
    'saved', v_saved
  );
end;
$$;

create or replace function public.create_attendance_token(p_session_id uuid, p_seconds integer default 10)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_session public.sessions%rowtype;
  v_code text;
  v_row public.attendance_tokens%rowtype;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_session from public.sessions where id = p_session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_session.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this session.' using errcode = '42501';
  end if;

  v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5));

  insert into public.attendance_tokens (session_id, code, expires_at, created_by)
  values (p_session_id, v_code, now() + (greatest(1, least(coalesce(p_seconds, 10), 7200)) * interval '1 second'), v_profile.id)
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

create or replace function public.public_session(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_token public.attendance_tokens%rowtype;
  v_session public.sessions%rowtype;
  v_institution public.institutions%rowtype;
begin
  select * into v_token from public.attendance_tokens
  where token::text = p_token or code = upper(p_token)
  limit 1;

  if v_token.id is null then
    raise exception 'This check-in code is not recognised.' using errcode = 'P0001';
  end if;
  if v_token.expires_at < now() then
    raise exception 'This check-in code has expired.' using errcode = 'P0001';
  end if;

  select * into v_session from public.sessions where id = v_token.session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if v_session.status = 'cancelled' then
    raise exception 'This session has been cancelled.' using errcode = 'P0001';
  end if;

  select * into v_institution from public.institutions where id = v_session.institution_id;

  return jsonb_build_object(
    'session', (select to_jsonb(s) from public.session_overview s where s.id = v_session.id),
    'expires_at', v_token.expires_at,
    'institution', to_jsonb(v_institution)
  );
end;
$$;

create or replace function public.public_check_in(p_token text, p_student_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token public.attendance_tokens%rowtype;
  v_session public.sessions%rowtype;
  v_student public.students%rowtype;
  v_existing public.attendance%rowtype;
  v_late boolean;
  v_status text;
  v_minutes int;
begin
  select * into v_token from public.attendance_tokens
  where token::text = p_token or code = upper(p_token)
  limit 1;

  if v_token.id is null then
    raise exception 'This check-in code is not recognised.' using errcode = 'P0001';
  end if;
  if v_token.expires_at < now() then
    raise exception 'This check-in code has expired.' using errcode = 'P0001';
  end if;

  select * into v_session from public.sessions where id = v_token.session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if v_session.status = 'cancelled' then
    raise exception 'This session has been cancelled.' using errcode = 'P0001';
  end if;

  select * into v_student from public.students
  where lower(student_number) = lower(trim(p_student_number))
  limit 1;

  if v_student.id is null then
    raise exception 'No student matches this student number.' using errcode = 'P0001';
  end if;
  if v_student.class_id <> v_session.class_id then
    raise exception 'You are not enrolled in this class.' using errcode = '42501';
  end if;

  select * into v_existing from public.attendance
  where session_id = v_session.id and student_id = v_student.id;

  if v_existing.id is not null and v_existing.status in ('present', 'late') then
    return jsonb_build_object(
      'already', true,
      'status', v_existing.status,
      'student', jsonb_build_object('full_name', v_student.full_name, 'student_number', v_student.student_number),
      'session', (select to_jsonb(s) from public.session_overview s where s.id = v_session.id)
    );
  end if;

  v_late := now() > v_session.starts_at + interval '10 minutes';
  v_status := case when v_late then 'late' else 'present' end;
  v_minutes := case when v_late then greatest(1, floor(extract(epoch from (now() - v_session.starts_at)) / 60)::int) else 0 end;

  insert into public.attendance (session_id, student_id, status, minutes_late, note, method, marked_by, marked_at)
  values (v_session.id, v_student.id, v_status, v_minutes, null, 'qr', v_session.teacher_id, now())
  on conflict (session_id, student_id) do update
  set status = excluded.status,
      minutes_late = excluded.minutes_late,
      method = 'qr',
      marked_by = excluded.marked_by,
      marked_at = excluded.marked_at;

  update public.sessions set attendance_taken = true where id = v_session.id;

  return jsonb_build_object(
    'already', false,
    'status', v_status,
    'student', jsonb_build_object('full_name', v_student.full_name, 'student_number', v_student.student_number),
    'session', (select to_jsonb(s) from public.session_overview s where s.id = v_session.id)
  );
end;
$$;

grant execute on function public.session_attendance(uuid) to authenticated;
grant execute on function public.save_attendance(uuid, jsonb) to authenticated;
grant execute on function public.create_attendance_token(uuid, integer) to authenticated;
grant execute on function public.public_session(text) to authenticated, anon;
grant execute on function public.public_check_in(text, text) to authenticated, anon;

-- ----------------------------------------------------------------------------
-- Schedule change RPCs
-- ----------------------------------------------------------------------------

create or replace function public.cancel_session(p_session_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_session public.sessions%rowtype;
  v_class_code text;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_session from public.sessions where id = p_session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_session.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this session.' using errcode = '42501';
  end if;

  update public.sessions
  set status = 'cancelled',
      cancelled_reason = coalesce(nullif(trim(p_reason), ''), 'Session cancelled by the teacher.')
  where id = p_session_id
  returning * into v_session;

  select code into v_class_code from public.classes where id = v_session.class_id;

  insert into public.activity_log (institution_id, actor_id, action, entity_type, entity_id, meta)
  values (v_session.institution_id, v_profile.id, 'session.cancelled', 'session', p_session_id,
    jsonb_build_object('class', v_class_code, 'reason', v_session.cancelled_reason));

  return (select to_jsonb(s) from public.session_overview s where s.id = p_session_id);
end;
$$;

create or replace function public.reschedule_session(
  p_session_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_room text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_session public.sessions%rowtype;
  v_class_code text;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_session from public.sessions where id = p_session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_session.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this session.' using errcode = '42501';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'The end time must be after the start time.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.sessions s
    where s.id <> p_session_id
      and s.status <> 'cancelled'
      and (s.teacher_id = v_session.teacher_id or s.class_id = v_session.class_id)
      and s.starts_at < p_ends_at
      and s.ends_at > p_starts_at
  ) then
    raise exception 'The new time conflicts with another session.' using errcode = '23505';
  end if;

  update public.sessions
  set original_starts_at = coalesce(original_starts_at, starts_at),
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      room = coalesce(nullif(trim(p_room), ''), room),
      status = 'scheduled',
      reschedule_reason = nullif(trim(p_reason), '')
  where id = p_session_id
  returning * into v_session;

  select code into v_class_code from public.classes where id = v_session.class_id;

  insert into public.activity_log (institution_id, actor_id, action, entity_type, entity_id, meta)
  values (v_session.institution_id, v_profile.id, 'session.rescheduled', 'session', p_session_id,
    jsonb_build_object('class', v_class_code, 'to', to_char(p_starts_at at time zone 'Africa/Casablanca', 'Dy DD Mon HH24:MI')));

  insert into public.notifications (user_id, actor_id, kind, title, body, link)
  values (
    v_session.teacher_id, v_profile.id, 'schedule', 'Session rescheduled',
    concat('A session for ', v_class_code, ' moved to ', to_char(p_starts_at at time zone 'Africa/Casablanca', 'Dy DD Mon HH24:MI'), '.'),
    '/teacher/timetable'
  );

  return (select to_jsonb(s) from public.session_overview s where s.id = p_session_id);
end;
$$;

create or replace function public.postpone_session(
  p_session_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_session public.sessions%rowtype;
  v_class_code text;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_session from public.sessions where id = p_session_id;
  if v_session.id is null then
    raise exception 'Session not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_session.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this session.' using errcode = '42501';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'The end time must be after the start time.' using errcode = '22023';
  end if;

  update public.sessions
  set original_starts_at = coalesce(original_starts_at, starts_at),
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      status = 'postponed',
      postpone_reason = nullif(trim(p_reason), '')
  where id = p_session_id
  returning * into v_session;

  select code into v_class_code from public.classes where id = v_session.class_id;

  insert into public.activity_log (institution_id, actor_id, action, entity_type, entity_id, meta)
  values (v_session.institution_id, v_profile.id, 'session.postponed', 'session', p_session_id,
    jsonb_build_object('class', v_class_code, 'to', to_char(p_starts_at at time zone 'Africa/Casablanca', 'Dy DD Mon HH24:MI')));

  return (select to_jsonb(s) from public.session_overview s where s.id = p_session_id);
end;
$$;

grant execute on function public.cancel_session(uuid, text) to authenticated;
grant execute on function public.reschedule_session(uuid, timestamptz, timestamptz, text, text) to authenticated;
grant execute on function public.postpone_session(uuid, timestamptz, timestamptz, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Import RPCs
-- ----------------------------------------------------------------------------

create or replace function public.import_students(p_class_id uuid, p_students jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_class public.classes%rowtype;
  v_row jsonb;
  v_index int := 0;
  v_created int := 0;
  v_errors jsonb := '[]'::jsonb;
  v_name text;
  v_number text;
  v_email text;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_class from public.classes where id = p_class_id;
  if v_class.id is null then
    raise exception 'Class not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_class.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this class.' using errcode = '42501';
  end if;

  for v_row in select * from jsonb_array_elements(coalesce(p_students, '[]'::jsonb))
  loop
    v_index := v_index + 1;
    v_name := trim(coalesce(v_row ->> 'full_name', ''));
    v_number := upper(trim(coalesce(v_row ->> 'student_number', '')));
    v_email := lower(trim(coalesce(v_row ->> 'email', '')));

    if v_name = '' or v_number = '' or v_email = '' then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', 'Missing required field.'));
      continue;
    end if;
    if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', 'Invalid email address.'));
      continue;
    end if;
    if exists (select 1 from public.students where student_number = v_number or lower(email) = v_email) then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', concat(v_number, ' already exists.')));
      continue;
    end if;

    insert into public.students (
      institution_id, class_id, full_name, email, student_number, program, level, phone, status
    ) values (
      v_class.institution_id,
      p_class_id,
      v_name,
      v_email,
      v_number,
      coalesce(nullif(trim(v_row ->> 'program'), ''), v_class.department),
      coalesce(nullif(trim(v_row ->> 'level'), ''), v_class.level),
      nullif(trim(v_row ->> 'phone'), ''),
      'active'
    );
    v_created := v_created + 1;
  end loop;

  if v_created > 0 then
    insert into public.activity_log (institution_id, actor_id, action, entity_type, entity_id, meta)
    values (v_class.institution_id, v_profile.id, 'student.imported', 'class', p_class_id,
      jsonb_build_object('class', v_class.code, 'count', v_created));
  end if;

  return jsonb_build_object(
    'created', v_created,
    'errors', v_errors,
    'total', v_index
  );
end;
$$;

create or replace function public.import_timetable(p_class_id uuid, p_rows jsonb, p_weeks integer default 8)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_class public.classes%rowtype;
  v_row jsonb;
  v_module public.modules%rowtype;
  v_index int := 0;
  v_week int;
  v_created int := 0;
  v_errors jsonb := '[]'::jsonb;
  v_day int;
  v_date date;
  v_start timestamptz;
  v_end timestamptz;
  v_monday date;
  v_day_names text[] := array['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  v_start_time time;
  v_end_time time;
  v_weeks int := greatest(1, least(coalesce(p_weeks, 8), 20));
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  select * into v_class from public.classes where id = p_class_id;
  if v_class.id is null then
    raise exception 'Class not found.' using errcode = 'P0001';
  end if;
  if not public.ct_is_admin() and v_class.teacher_id <> v_profile.id then
    raise exception 'You do not have access to this class.' using errcode = '42501';
  end if;

  v_monday := date_trunc('week', now() at time zone 'Africa/Casablanca')::date;

  for v_row in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb))
  loop
    v_index := v_index + 1;

    select * into v_module from public.modules
    where class_id = p_class_id
      and (lower(code) = lower(trim(coalesce(v_row ->> 'module', ''))) or lower(name) = lower(trim(coalesce(v_row ->> 'module', ''))))
    limit 1;

    if v_module.id is null then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', concat('Unknown module “', coalesce(v_row ->> 'module', ''), '”.')));
      continue;
    end if;

    v_day := array_position(v_day_names, lower(trim(coalesce(v_row ->> 'day', ''))));
    if v_day is null then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', 'Day must be Monday–Saturday.'));
      continue;
    end if;

    begin
      v_start_time := (v_row ->> 'start')::time;
      v_end_time := (v_row ->> 'end')::time;
    exception when others then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', 'Times must use HH:MM.'));
      continue;
    end;

    if v_end_time <= v_start_time then
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_index, 'message', 'End time must be after start time.'));
      continue;
    end if;

    for v_week in 0..(v_weeks - 1)
    loop
      v_date := v_monday + (v_day - 1) + (v_week * 7);
      v_start := (v_date + v_start_time) at time zone 'Africa/Casablanca';
      v_end := (v_date + v_end_time) at time zone 'Africa/Casablanca';

      if v_start < now() then
        continue;
      end if;
      if exists (
        select 1 from public.sessions s
        where s.status <> 'cancelled'
          and (s.teacher_id = v_module.teacher_id or s.class_id = p_class_id)
          and s.starts_at < v_end
          and s.ends_at > v_start
      ) then
        continue;
      end if;

      insert into public.sessions (
        institution_id, class_id, module_id, teacher_id, starts_at, ends_at, room, status
      ) values (
        v_class.institution_id, p_class_id, v_module.id, v_module.teacher_id, v_start, v_end,
        coalesce(nullif(trim(v_row ->> 'room'), ''), v_class.room), 'scheduled'
      );
      v_created := v_created + 1;
    end loop;
  end loop;

  if v_created > 0 then
    insert into public.activity_log (institution_id, actor_id, action, entity_type, entity_id, meta)
    values (v_class.institution_id, v_profile.id, 'timetable.imported', 'class', p_class_id,
      jsonb_build_object('class', v_class.code, 'sessions', v_created));
  end if;

  return jsonb_build_object('created', v_created, 'errors', v_errors, 'weeks', v_weeks);
end;
$$;

grant execute on function public.import_students(uuid, jsonb) to authenticated;
grant execute on function public.import_timetable(uuid, jsonb, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- Reports
-- ----------------------------------------------------------------------------

create or replace function public.report_summary(
  p_from date default null,
  p_to date default null,
  p_class_id uuid default null,
  p_module_id uuid default null,
  p_teacher_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_institution public.institutions%rowtype;
  v_from timestamptz := coalesce(p_from::timestamptz, now() - interval '30 days');
  v_to timestamptz := coalesce((p_to + 1)::timestamptz, now());
  v_teacher uuid;
  v_sessions uuid[];
  v_kpis jsonb;
  v_by_class jsonb;
  v_by_module jsonb;
  v_by_student jsonb;
  v_session_rows jsonb;
  v_trend jsonb;
  v_teachers jsonb;
  v_classes jsonb;
  v_modules jsonb;
  v_threshold int := 75;
begin
  select * into v_profile from public.profiles where id = public.ct_current_profile_id();
  if v_profile.id is null then
    raise exception 'Profile not found.' using errcode = 'P0001';
  end if;
  select * into v_institution from public.institutions where id = v_profile.institution_id;

  if v_profile.role = 'admin' then
    v_teacher := p_teacher_id;
  else
    v_teacher := v_profile.id;
  end if;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_sessions
  from public.sessions
  where institution_id = v_profile.institution_id
    and status <> 'cancelled'
    and (status = 'completed' or attendance_taken)
    and starts_at >= v_from
    and starts_at < v_to
    and (p_class_id is null or class_id = p_class_id)
    and (p_module_id is null or module_id = p_module_id)
    and (v_teacher is null or teacher_id = v_teacher);

  select coalesce(attendance_threshold, 75) into v_threshold
  from public.institution_settings where institution_id = v_profile.institution_id;
  v_threshold := coalesce(v_threshold, 75);

  v_kpis := public.ct_attendance_stats(v_sessions) || jsonb_build_object(
    'sessions', coalesce(array_length(v_sessions, 1), 0),
    'students', (
      select count(distinct a.student_id) from public.attendance a
      where a.session_id = any(v_sessions)
    ),
    'threshold', v_threshold
  );

  select coalesce(jsonb_agg(row order by (row ->> 'rate')::int desc), '[]'::jsonb)
  into v_by_class
  from (
    select jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'code', c.code,
      'teacher_name', coalesce(p.full_name, '—'),
      'students', (select count(*) from public.students st where st.class_id = c.id),
      'sessions', count(distinct s.id),
      'present', count(a.id) filter (where a.status = 'present'),
      'absent', count(a.id) filter (where a.status = 'absent'),
      'late', count(a.id) filter (where a.status = 'late'),
      'excused', count(a.id) filter (where a.status = 'excused'),
      'total', count(a.id),
      'rate', case when count(a.id) = 0 then 0 else round(100.0 * count(a.id) filter (where a.status in ('present', 'late', 'excused')) / count(a.id)) end
    ) as row
    from public.sessions s
    join public.classes c on c.id = s.class_id
    left join public.profiles p on p.id = c.teacher_id
    left join public.attendance a on a.session_id = s.id
    where s.id = any(v_sessions)
    group by c.id, c.name, c.code, p.full_name
  ) t;

  select coalesce(jsonb_agg(row order by (row ->> 'rate')::int desc), '[]'::jsonb)
  into v_by_module
  from (
    select jsonb_build_object(
      'id', m.id,
      'name', m.name,
      'code', m.code,
      'class_code', c.code,
      'sessions', count(distinct s.id),
      'present', count(a.id) filter (where a.status = 'present'),
      'absent', count(a.id) filter (where a.status = 'absent'),
      'late', count(a.id) filter (where a.status = 'late'),
      'excused', count(a.id) filter (where a.status = 'excused'),
      'total', count(a.id),
      'rate', case when count(a.id) = 0 then 0 else round(100.0 * count(a.id) filter (where a.status in ('present', 'late', 'excused')) / count(a.id)) end
    ) as row
    from public.sessions s
    join public.modules m on m.id = s.module_id
    join public.classes c on c.id = s.class_id
    left join public.attendance a on a.session_id = s.id
    where s.id = any(v_sessions)
    group by m.id, m.name, m.code, c.code
  ) t;

  select coalesce(jsonb_agg(row order by (row ->> 'rate')::int asc), '[]'::jsonb)
  into v_by_student
  from (
    select jsonb_build_object(
      'id', st.id,
      'full_name', st.full_name,
      'student_number', st.student_number,
      'class_code', c.code,
      'class_id', st.class_id,
      'present', count(a.id) filter (where a.status = 'present'),
      'absent', count(a.id) filter (where a.status = 'absent'),
      'late', count(a.id) filter (where a.status = 'late'),
      'excused', count(a.id) filter (where a.status = 'excused'),
      'total', count(a.id),
      'rate', case when count(a.id) = 0 then 0 else round(100.0 * count(a.id) filter (where a.status in ('present', 'late', 'excused')) / count(a.id)) end
    ) as row
    from public.students st
    join public.classes c on c.id = st.class_id
    join public.attendance a on a.student_id = st.id and a.session_id = any(v_sessions)
    group by st.id, st.full_name, st.student_number, c.code, st.class_id
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'starts_at', s.starts_at,
    'class_code', s.class_code,
    'module_name', s.module_name,
    'teacher_name', s.teacher_name,
    'status', s.status,
    'rate', s.attendance_rate,
    'present', s.present,
    'absent', s.absent,
    'late', s.late,
    'total', s.total
  ) order by s.starts_at desc), '[]'::jsonb)
  into v_session_rows
  from public.session_overview s
  where s.id = any(v_sessions);

  v_trend := public.ct_week_trend(v_sessions, 8);

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'full_name', full_name) order by full_name), '[]'::jsonb)
  into v_teachers
  from public.profiles
  where institution_id = v_profile.institution_id
    and role = 'teacher'
    and (v_profile.role = 'admin' or id = v_profile.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code) order by c.code), '[]'::jsonb)
  into v_classes
  from public.classes c
  where c.institution_id = v_profile.institution_id
    and (v_profile.role = 'admin' or c.teacher_id = v_profile.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'code', m.code, 'class_id', m.class_id) order by m.name), '[]'::jsonb)
  into v_modules
  from public.modules m
  join public.classes c on c.id = m.class_id
  where c.institution_id = v_profile.institution_id
    and (v_profile.role = 'admin' or c.teacher_id = v_profile.id);

  return jsonb_build_object(
    'kpis', v_kpis,
    'by_class', v_by_class,
    'by_module', v_by_module,
    'by_student', v_by_student,
    'sessions', v_session_rows,
    'trend', v_trend,
    'range', jsonb_build_object('from', v_from, 'to', v_to),
    'teachers', v_teachers,
    'classes', v_classes,
    'modules', v_modules
  );
end;
$$;

grant execute on function public.report_summary(date, date, uuid, uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Realtime (optional, used by future live registers)
-- ----------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.attendance;
    alter publication supabase_realtime add table public.sessions;
  end if;
exception when duplicate_object then
  null;
end;
$$;

-- ----------------------------------------------------------------------------
-- Done. Run supabase/seed.sql next for the ISSA Casablanca demo institution.
-- ----------------------------------------------------------------------------
