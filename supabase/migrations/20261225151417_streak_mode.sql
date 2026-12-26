-- StudyBuddy: streak mode (Anudeep, 2026-12-25).
--
--   * What a day needs to count for the streak: 30 minutes of study ('minutes', which everyone starts with), or the
--     person's daily goal ('goal'). The study counted is the same in both: focus mode and study rooms together.
--   * A day never needs less than 30 minutes, and a daily goal can no longer be set below that.
--   * Once someone sets a mode, it stays for a month from that moment. The mode everyone starts with was never set, so
--     it isn't locked, and picking the mode already in use changes nothing.
--   * A new mode counts from today when nothing was studied today, and from tomorrow otherwise, like a new daily goal:
--     nobody makes a day easier halfway through. study_days.target_seconds keeps what each day needed, so neither a new
--     mode nor a new goal changes a day that is over.
--
-- my_streak() gets "targetMinutes", "mode", "nextMode" and "modeLockedUntil". Everything it already answered is
-- unchanged, so the version of the app that is live when this runs keeps working.

-- ---------------------------------------------------------------------------
-- A daily goal is at least 30 minutes
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_daily_goal_minutes_check;
alter table public.profiles add constraint profiles_daily_goal_minutes_check check (daily_goal_minutes between 30 and 1440);
alter table public.daily_targets drop constraint daily_targets_goal_minutes_check;
alter table public.daily_targets add constraint daily_targets_goal_minutes_check check (goal_minutes between 30 and 1440);

-- ---------------------------------------------------------------------------
-- The mode
-- ---------------------------------------------------------------------------

-- One row each time someone sets a mode; the latest one that has started is in force.
create table public.streak_modes (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  mode          text not null check (mode in ('minutes', 'goal')),
  set_at        timestamptz not null default now(),
  -- The first day it counts for.
  starts_on     date not null,
  -- A month after set_at on the person's own calendar.
  locked_until  timestamptz not null check (locked_until > set_at)
);

create index streak_modes_user_idx on public.streak_modes (user_id, id desc);

alter table public.streak_modes enable row level security;
create policy "Streak modes: read own" on public.streak_modes for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.streak_modes from anon, authenticated;
grant select on public.streak_modes to authenticated;
grant all on public.streak_modes to service_role;

-- What the day needed, or needs. Every day so far needed 30 minutes.
alter table public.study_days add column target_seconds integer not null default 1800 check (target_seconds >= 1800);

create or replace function private.streak_mode(p_user uuid, p_day date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select m.mode from public.streak_modes m where m.user_id = p_user and m.starts_on <= p_day order by m.id desc limit 1), 'minutes');
$$;

-- The study a day needs, in seconds.
create or replace function private.streak_target(p_user uuid, p_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 60 * case when private.streak_mode(p_user, p_day) = 'goal' then greatest(30, coalesce(
    (select t.goal_minutes from public.daily_targets t where t.user_id = p_user and t.day = p_day),
    (select p.daily_goal_minutes from public.profiles p where p.id = p_user))) else 30 end;
$$;

-- As in the streak_freezes migration, except that each day has a target of its own.
create or replace function private.sync_streak(p_user uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max      constant integer := 3;
  c_run      constant integer := 5;
  v_tz       text := coalesce((select p.timezone from public.profiles p where p.id = p_user), 'UTC');
  s          public.user_streaks%rowtype;
  d          public.study_days%rowtype;
  v_studied  tstzmultirange;
  v_seconds  integer;
begin
  insert into public.user_streaks (user_id, day) values (p_user, (p_now at time zone v_tz)::date)
  on conflict (user_id) do nothing;
  -- One at a time per person. Always the streak before the seat, so two requests can't wait for each other.
  select * into s from public.user_streaks where user_id = p_user for update;
  perform private.settle_seat(p_user);

  select * into d from public.study_days where user_id = p_user and day = s.day;
  if not found then
    insert into public.study_days (user_id, day, starts_at, ends_at)
    values (p_user, s.day, s.day::timestamp at time zone v_tz, (s.day + 1)::timestamp at time zone v_tz)
    returning * into d;
  end if;
  v_studied := private.studied(p_user, d.starts_at, p_now);

  loop
    -- A day is judged by the mode and the goal it began with: they stop following changes once something is studied.
    if d.status = 'open' and d.study_seconds = 0 then
      d.target_seconds := private.streak_target(p_user, d.day);
    end if;
    select coalesce(round(sum(extract(epoch from upper(x) - lower(x)))), 0) into v_seconds
    from unnest(v_studied * tstzmultirange(tstzrange(d.starts_at, d.ends_at))) x;
    -- A restarted timer takes its time back, but not from a day that is already done.
    d.study_seconds := case when d.status = 'completed' then greatest(d.study_seconds, v_seconds) else v_seconds end;

    if d.status = 'open' and v_seconds >= d.target_seconds then
      d.status := 'completed';
      d.completed_at := least(p_now, d.ends_at);
      s.current_streak := s.current_streak + 1;
      s.longest_streak := greatest(s.longest_streak, s.current_streak);
      if s.freeze_progress + 1 < c_run then
        s.freeze_progress := s.freeze_progress + 1;
      else
        s.freeze_progress := 0;
        d.freeze_earned := s.freezes < c_max;
        s.freezes := least(s.freezes + 1, c_max);
      end if;
    end if;

    if p_now >= d.ends_at and d.status = 'open' and d.ends_at > d.starts_at then
      s.freeze_progress := 0;
      if s.current_streak > 0 and s.freezes > 0 then
        s.freezes := s.freezes - 1;
        d.status := 'frozen';
      else
        d.status := 'missed';
      end if;
    end if;

    if d.status = 'missed' and s.current_streak = 0 and v_seconds = 0 or d.ends_at = d.starts_at then
      -- Nothing studied and nothing lost, or a day skipped by moving to another time zone: nothing to remember.
      delete from public.study_days where user_id = p_user and day = d.day;
    else
      if d.status = 'missed' then
        s.current_streak := 0;
      end if;
      d.streak := s.current_streak;
      update public.study_days
      set study_seconds = d.study_seconds, status = d.status, completed_at = d.completed_at,
          freeze_earned = d.freeze_earned, streak = d.streak, target_seconds = d.target_seconds
      where user_id = p_user and day = d.day
        and (study_seconds, status, streak, target_seconds) is distinct from (d.study_seconds, d.status, d.streak, d.target_seconds);
    end if;
    exit when p_now < d.ends_at;

    insert into public.study_days (user_id, day, starts_at, ends_at)
    values (p_user, d.day + 1, d.ends_at, greatest(d.ends_at, (d.day + 2)::timestamp at time zone v_tz))
    returning * into d;
    s.day := d.day;
  end loop;

  update public.user_streaks
  set current_streak = s.current_streak, longest_streak = s.longest_streak, freezes = s.freezes,
      freeze_progress = s.freeze_progress, day = s.day
  where user_id = p_user
    and (current_streak, longest_streak, freezes, freeze_progress, day)
        is distinct from (s.current_streak, s.longest_streak, s.freezes, s.freeze_progress, s.day);
end;
$$;


-- Brings the streak up to now under the old goal before a new one is saved, so days that are over, and a day that has
-- begun, keep the goal they had.
create or replace function private.goal_changing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.streak_modes m where m.user_id = new.id) then
    perform private.sync_streak(new.id);
  end if;
  return new;
end;
$$;

create trigger profiles_goal_changing before update of daily_goal_minutes on public.profiles
for each row when (old.daily_goal_minutes is distinct from new.daily_goal_minutes) execute function private.goal_changing();

create or replace function public.my_streak()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_until timestamptz := now() + interval '1 second';
begin
  if v_user is null then
    raise exception 'Sign in to see your streak.' using errcode = '42501';
  end if;
  perform private.sync_streak(v_user);
  perform private.settle_streak_goal(v_user);
  return (
    select jsonb_build_object(
      'streak', s.current_streak, 'longest', s.longest_streak,
      'freezes', s.freezes, 'freezeProgress', s.freeze_progress,
      'today', s.day, 'todaySeconds', d.study_seconds, 'todayDone', d.status = 'completed',
      'targetMinutes', d.target_seconds / 60,
      'mode', private.streak_mode(v_user, s.day),
      -- Set, but from tomorrow. Null when today's mode goes on.
      'nextMode', nullif(private.streak_mode(v_user, s.day + 1), private.streak_mode(v_user, s.day)),
      'modeLockedUntil', (
        select max(m.locked_until) from public.streak_modes m where m.user_id = v_user and m.locked_until > now()),
      'totalDays', (select count(*) from public.study_days x where x.user_id = v_user and x.status = 'completed'),
      -- The latest goal, reached or not. Null when none was ever set.
      'goal', (
        select jsonb_build_object('id', g.id, 'days', g.days, 'reachedOn', g.reached_on)
        from public.streak_goals g where g.user_id = v_user order by g.id desc limit 1),
      'goalsReached', (select count(*) from public.streak_goals g where g.user_id = v_user and g.reached_on is not null),
      -- Study time is running right now.
      'counting', exists (
          select 1 from public.study_sessions x where x.user_id = v_user and x.ended_at is null
            and x.run_started_at is not null and not isempty(private.session_ranges(x, 'focus', now(), v_until)))
        or exists (
          select 1 from public.study_room_members m join public.study_rooms r on r.id = m.room_id
          where m.user_id = v_user and private.seat_taken(m) and not isempty(private.seat_ranges(m, r, now(), v_until))),
      'days', (
        select jsonb_agg(jsonb_build_object('day', g.day::date, 'status', coalesce(x.status, 'none'),
                                            'minutes', coalesce(x.study_seconds, 0) / 60, 'freezeEarned', coalesce(x.freeze_earned, false))
                         order by g.day)
        from generate_series((s.day - 6)::timestamp, s.day::timestamp, interval '1 day') g(day)
        left join public.study_days x on x.user_id = v_user and x.day = g.day::date))
    from public.user_streaks s
    join public.study_days d on d.user_id = s.user_id and d.day = s.day
    where s.user_id = v_user);
end;
$$;


-- Sets the mode for a month, and answers with the streak like my_streak().
create or replace function public.set_streak_mode(p_mode text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_today  date;
  v_tz     text;
  v_begun  boolean;
begin
  if v_user is null then
    raise exception 'Sign in to set a streak mode.' using errcode = '42501';
  end if;
  if p_mode is null or p_mode not in ('minutes', 'goal') then
    raise exception 'Pick a streak mode.' using errcode = '22023';
  end if;
  -- Locks the person's streak, so two devices can't both set a mode.
  perform private.sync_streak(v_user);
  select s.day, p.timezone, d.study_seconds > 0 into v_today, v_tz, v_begun
  from public.user_streaks s
  join public.profiles p on p.id = s.user_id
  join public.study_days d on d.user_id = s.user_id and d.day = s.day
  where s.user_id = v_user;

  -- The latest one set, even if it starts tomorrow. The same again changes nothing, the lock included.
  if p_mode is distinct from coalesce(
       (select m.mode from public.streak_modes m where m.user_id = v_user order by m.id desc limit 1), 'minutes') then
    if exists (select 1 from public.streak_modes m where m.user_id = v_user and m.locked_until > now()) then
      raise exception 'Your streak mode is set for a month.' using errcode = 'PT409';
    end if;
    insert into public.streak_modes (user_id, mode, starts_on, locked_until)
    values (v_user, p_mode, v_today + v_begun::integer, (now() at time zone v_tz + interval '1 month') at time zone v_tz);
  end if;
  return public.my_streak();
end;
$$;

revoke execute on function private.streak_mode(uuid, date), private.streak_target(uuid, date), private.goal_changing(),
  private.sync_streak(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.my_streak(), public.set_streak_mode(text) from public, anon;
grant execute on function public.my_streak(), public.set_streak_mode(text) to authenticated;
