-- StudyBuddy: granted streaks (Anudeep, 2026-12-25).
--
--   * With the daily goal as the streak mode, a day that ends just short of the goal can still be granted. It then counts
--     like any completed day: for the streak, towards the next freeze and for the streak goal. No freeze is used.
--   * How close is close enough, and how often it can happen, is confidential. The numbers are only in
--     private.streak_grants in the live database, never in this repository, the app or anything it is sent. Without a
--     row there, nothing is granted.
--   * It is decided once, when the day is closed, in day order, so it doesn't matter when or how often anyone looks.
--
-- my_streak() says "granted" on such a day. Everything it already answered is unchanged, so the version of the app that
-- is live when this runs keeps working.

create table private.streak_grants (
  only_row   boolean primary key default true check (only_row),
  -- The part of the daily goal that has to be studied.
  share      numeric not null check (share > 0 and share < 1),
  -- For each person, in a calendar month of their own days.
  per_month  smallint not null check (per_month >= 0)
);
alter table private.streak_grants enable row level security;
revoke all on private.streak_grants from public, anon, authenticated;

alter table public.study_days add column granted boolean not null default false check (not granted or status = 'completed');

-- Whether a day that ended short of its goal is granted. A streak day never takes less than 30 minutes, granted or not.
create function private.grants_day(p_user uuid, p_day date, p_seconds integer, p_target integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p_seconds >= greatest(1800, ceil(p_target * g.share))
      and private.streak_mode(p_user, p_day) = 'goal'
      and g.per_month > (
        select count(*) from public.study_days d
        where d.user_id = p_user and d.granted
          and d.day >= date_trunc('month', p_day::timestamp)::date and d.day < p_day)
    from private.streak_grants g), false);
$$;

-- As in the streak_mode migration, with granted days.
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
  v_granted  boolean;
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

    -- Looked at only once the day is over: until then it can still be completed.
    v_granted := p_now >= d.ends_at and d.status = 'open' and v_seconds < d.target_seconds
      and private.grants_day(p_user, d.day, v_seconds, d.target_seconds);
    if d.status = 'open' and (v_seconds >= d.target_seconds or v_granted) then
      d.status := 'completed';
      d.granted := v_granted;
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
          freeze_earned = d.freeze_earned, streak = d.streak, target_seconds = d.target_seconds, granted = d.granted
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

-- As in the focus_rooms migration, with granted days.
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
      -- The focus timer is on, but they left the rooms (or don't join them), so it doesn't count.
      'outside', exists (select 1 from public.study_sessions x where x.user_id = v_user and x.ended_at is null and not x.roomed),
      'autoRoom', (select p.auto_room from public.profiles p where p.id = v_user),
      'days', (
        select jsonb_agg(jsonb_build_object('day', g.day::date, 'status', coalesce(x.status, 'none'),
                                            'minutes', coalesce(x.study_seconds, 0) / 60, 'freezeEarned', coalesce(x.freeze_earned, false),
                                            'granted', coalesce(x.granted, false))
                         order by g.day)
        from generate_series((s.day - 6)::timestamp, s.day::timestamp, interval '1 day') g(day)
        left join public.study_days x on x.user_id = v_user and x.day = g.day::date))
    from public.user_streaks s
    join public.study_days d on d.user_id = s.user_id and d.day = s.day
    where s.user_id = v_user);
end;
$$;

revoke execute on function private.grants_day(uuid, date, integer, integer), private.sync_streak(uuid, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.my_streak() from public, anon;
grant execute on function public.my_streak() to authenticated;
