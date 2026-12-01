-- ============================================================================
-- 0004 — enable row-level security and recreate policies
-- ----------------------------------------------------------------------------
-- If the tables were created by an older migration (or the RLS block did not
-- run), every signed-in user can read every row. This patch is idempotent and
-- restores the intended isolation: teachers only see their own classes,
-- students and sessions; students only see their own record.
-- ============================================================================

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

-- Views must run with the caller's privileges so the RLS policies below apply.
alter view public.class_overview set (security_invoker = true);
alter view public.module_overview set (security_invoker = true);
alter view public.student_overview set (security_invoker = true);
alter view public.session_overview set (security_invoker = true);
alter view public.teacher_overview set (security_invoker = true);

-- Remove any permissive leftovers from earlier schema versions before
-- recreating the intended policies.
do $$
declare
  r record;
begin
  for r in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'institutions', 'profiles', 'classes', 'modules', 'students',
        'sessions', 'attendance', 'attendance_tokens', 'notifications',
        'activity_log', 'institution_settings'
      )
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

drop policy if exists institutions_select on public.institutions;
create policy institutions_select on public.institutions
  for select to authenticated
  using (id = public.ct_current_institution_id());

drop policy if exists institutions_update on public.institutions;
create policy institutions_update on public.institutions
  for update to authenticated
  using (id = public.ct_current_institution_id() and public.ct_is_admin())
  with check (id = public.ct_current_institution_id() and public.ct_is_admin());

drop policy if exists profiles_select on public.profiles;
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

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (public.ct_is_admin() and institution_id = public.ct_current_institution_id());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = public.ct_current_profile_id() or public.ct_is_admin())
  with check (id = public.ct_current_profile_id() or public.ct_is_admin());

drop policy if exists classes_select on public.classes;
create policy classes_select on public.classes
  for select to authenticated
  using (public.ct_can_access_class(id));

drop policy if exists classes_insert on public.classes;
create policy classes_insert on public.classes
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  );

drop policy if exists classes_update on public.classes;
create policy classes_update on public.classes
  for update to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  with check (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

drop policy if exists classes_delete on public.classes;
create policy classes_delete on public.classes
  for delete to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

drop policy if exists modules_select on public.modules;
create policy modules_select on public.modules
  for select to authenticated
  using (public.ct_can_access_class(class_id));

drop policy if exists modules_insert on public.modules;
create policy modules_insert on public.modules
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and public.ct_can_access_class(class_id)
    and (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  );

drop policy if exists modules_update on public.modules;
create policy modules_update on public.modules
  for update to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  with check (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

drop policy if exists modules_delete on public.modules;
create policy modules_delete on public.modules
  for delete to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

drop policy if exists students_select on public.students;
create policy students_select on public.students
  for select to authenticated
  using (public.ct_can_access_student(id));

drop policy if exists students_insert on public.students;
create policy students_insert on public.students
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and public.ct_can_access_class(class_id)
  );

drop policy if exists students_update on public.students;
create policy students_update on public.students
  for update to authenticated
  using (public.ct_can_access_student(id))
  with check (public.ct_can_access_student(id));

drop policy if exists students_delete on public.students;
create policy students_delete on public.students
  for delete to authenticated
  using (public.ct_can_access_student(id));

drop policy if exists sessions_select on public.sessions;
create policy sessions_select on public.sessions
  for select to authenticated
  using (public.ct_can_access_session(id));

drop policy if exists sessions_insert on public.sessions;
create policy sessions_insert on public.sessions
  for insert to authenticated
  with check (
    institution_id = public.ct_current_institution_id()
    and public.ct_can_access_class(class_id)
    and (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  );

drop policy if exists sessions_update on public.sessions;
create policy sessions_update on public.sessions
  for update to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id())
  with check (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

drop policy if exists sessions_delete on public.sessions;
create policy sessions_delete on public.sessions
  for delete to authenticated
  using (public.ct_is_admin() or teacher_id = public.ct_current_profile_id());

drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance
  for select to authenticated
  using (
    public.ct_can_access_session(session_id)
    or exists (
      select 1 from public.students st
      where st.id = attendance.student_id and st.profile_id = public.ct_current_profile_id()
    )
  );

drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance
  for insert to authenticated
  with check (public.ct_can_access_session(session_id));

drop policy if exists attendance_update on public.attendance;
create policy attendance_update on public.attendance
  for update to authenticated
  using (public.ct_can_access_session(session_id))
  with check (public.ct_can_access_session(session_id));

drop policy if exists attendance_delete on public.attendance;
create policy attendance_delete on public.attendance
  for delete to authenticated
  using (public.ct_can_access_session(session_id));

drop policy if exists attendance_tokens_select on public.attendance_tokens;
create policy attendance_tokens_select on public.attendance_tokens
  for select to authenticated
  using (public.ct_can_access_session(session_id));

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (user_id = public.ct_current_profile_id());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = public.ct_current_profile_id())
  with check (user_id = public.ct_current_profile_id());

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications
  for delete to authenticated
  using (user_id = public.ct_current_profile_id());

drop policy if exists activity_select on public.activity_log;
create policy activity_select on public.activity_log
  for select to authenticated
  using (institution_id = public.ct_current_institution_id());

drop policy if exists institution_settings_select on public.institution_settings;
create policy institution_settings_select on public.institution_settings
  for select to authenticated
  using (institution_id = public.ct_current_institution_id());

drop policy if exists institution_settings_write on public.institution_settings;
create policy institution_settings_write on public.institution_settings
  for all to authenticated
  using (institution_id = public.ct_current_institution_id() and public.ct_is_admin())
  with check (institution_id = public.ct_current_institution_id() and public.ct_is_admin());

notify pgrst, 'reload schema';
