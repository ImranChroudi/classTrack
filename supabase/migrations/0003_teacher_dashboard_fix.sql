-- ============================================================================
-- 0003 — fix teacher_dashboard aggregation
-- ----------------------------------------------------------------------------
-- The next-sessions query aggregated jsonb but ordered the aggregate row by
-- s.starts_at, which PostgreSQL rejects. The rows are now limited in a
-- subquery before aggregation. Safe to run more than once.
-- ============================================================================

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

grant execute on function public.teacher_dashboard() to authenticated;
