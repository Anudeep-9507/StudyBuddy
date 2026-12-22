-- StudyBuddy: shared helpers and user profiles.
--
-- Every user-owned table carries user_id and is isolated with RLS.
-- Helper functions live in the "private" schema, which is not exposed
-- through the Data API.

create schema if not exists private;
revoke all on schema private from public;
-- Policies run as the calling role, so it needs usage to call the helpers.
grant usage on schema private to authenticated;

-- Keeps updated_at current on every table that has one.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created by trigger on sign-up.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  username            text unique
                        check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name        text not null
                        check (char_length(display_name) between 1 and 60),
  avatar_url          text check (avatar_url is null or avatar_url ~ '^https://'),
  -- IANA zone; decides what "today" means for goals, streaks and revisions.
  timezone            text not null default 'UTC',
  daily_goal_minutes  integer not null default 120
                        check (daily_goal_minutes between 0 and 1440),
  -- Days after studying a topic on which each revision round falls.
  revision_ladder     integer[] not null default '{1,3,7,14,30}'
                        check (cardinality(revision_ladder) between 1 and 10
                               and 0 < all (revision_ladder)),
  week_starts_on      smallint not null default 1
                        check (week_starts_on between 0 and 6), -- 0 = Sunday
  theme               text not null default 'system'
                        check (theme in ('system', 'light', 'dark')),
  buddy_muted         boolean not null default false,
  buddy_hidden        boolean not null default false,
  onboarded_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on column public.profiles.revision_ladder is
  'Offsets in days from the study date for revision rounds 1..n.';

-- Rejects time zones Postgres does not know, so later date maths never fails.
create or replace function private.check_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform now() at time zone new.timezone;
  return new;
exception when invalid_parameter_value then
  raise exception 'Unknown time zone "%". Pick one from the list.', new.timezone
    using errcode = '22023';
end;
$$;

create trigger profiles_check
  before insert or update of timezone on public.profiles
  for each row execute function private.check_profile();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Creates the profile when Supabase Auth creates a user. Reads optional
-- display_name / full_name / timezone from the sign-up metadata.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_tz   text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  v_name := left(coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  ), 60);

  begin
    perform now() at time zone v_tz;
  exception when invalid_parameter_value then
    v_tz := 'UTC';
  end;

  insert into public.profiles (id, display_name, timezone)
  values (new.id, v_name, v_tz);
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- "Today" for a user, in their own time zone.
create or replace function private.user_today(p_user uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce(
    (select p.timezone from public.profiles p where p.id = p_user), 'UTC'))::date;
$$;

grant execute on function private.user_today(uuid) to authenticated;

alter table public.profiles enable row level security;

-- Profile visibility to friends and group mates is added in the social
-- migration, once those tables exist.
create policy "Profiles: read own"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Rows are created by the auth trigger and removed with the auth user.
revoke insert, delete on public.profiles from anon, authenticated;
revoke all on public.profiles from anon;
