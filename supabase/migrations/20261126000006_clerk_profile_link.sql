-- Clerk auth migration for ClassTrack
-- Run this in Supabase SQL editor if you keep Supabase as the app database.
-- Clerk manages authentication; Supabase profiles can be linked via clerk_id.

alter table public.profiles
  add column if not exists clerk_id text unique;

create index if not exists profiles_clerk_id_idx on public.profiles (clerk_id) where clerk_id is not null;

-- Optional: if you no longer use Supabase Auth trigger, disable it.
-- drop trigger if exists on_auth_user_created on auth.users;
