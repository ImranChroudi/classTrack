-- ============================================================================
-- 0006 — block double-booked sessions
-- ----------------------------------------------------------------------------
-- A teacher cannot have two sessions at the same time, and a class cannot have
-- two sessions at the same time. Cancelled sessions are ignored. The app checks
-- this before inserting, and this trigger enforces it in the database too.
-- Safe to run more than once.
-- ============================================================================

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

drop trigger if exists sessions_conflict_guard on public.sessions;
create trigger sessions_conflict_guard
before insert or update of starts_at, ends_at, class_id, teacher_id, status
on public.sessions
for each row execute function public.guard_session_conflict();

notify pgrst, 'reload schema';
