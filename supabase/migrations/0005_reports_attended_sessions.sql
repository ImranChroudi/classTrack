-- ============================================================================
-- 0005 — include attended sessions in reports
-- ----------------------------------------------------------------------------
-- A session only became 'completed' once its end time had passed, so taking
-- attendance during a live class left it 'scheduled' and the reports page
-- showed nothing. Reports now include any session with attendance recorded.
-- Safe to run more than once.
-- ============================================================================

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
