-- StudyBuddy: with the daily goal as the streak mode, a new goal starts tomorrow (Anudeep, 2026-12-26).
--
--   * What a day needs for the streak is set when the day begins and doesn't change with the goal, studied or not. Until
--     now a day without study followed a new goal, so a lower goal late in the day could save the streak.
--   * Only a new streak mode changes what today needs, and only while nothing was studied, as before. Going from 30
--     minutes to the daily goal can't make today easier: no goal is under 30 minutes.
--   * daily_targets no longer counts for the streak. People can write it themselves, and goal_changing() brings the streak
--     up to now before a goal changes, so the profile always has the goal of the days still to come.

create or replace function private.streak_target(p_user uuid, p_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select 60 * case when private.streak_mode(p_user, p_day) = 'goal' then greatest(30, coalesce(
    (select p.daily_goal_minutes from public.profiles p where p.id = p_user), 30)) else 30 end;
$$;

-- As in the granted_streak migration, except that a day gets its target when it is added.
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
    insert into public.study_days (user_id, day, starts_at, ends_at, target_seconds)
    values (p_user, s.day, s.day::timestamp at time zone v_tz, (s.day + 1)::timestamp at time zone v_tz,
            private.streak_target(p_user, s.day))
    returning * into d;
  end if;
  v_studied := private.studied(p_user, d.starts_at, p_now);

  loop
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

    insert into public.study_days (user_id, day, starts_at, ends_at, target_seconds)
    values (p_user, d.day + 1, d.ends_at, greatest(d.ends_at, (d.day + 2)::timestamp at time zone v_tz),
            private.streak_target(p_user, d.day + 1))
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

-- As in the streak_mode migration, except that it sets what today needs when the mode counts from today.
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
    if not v_begun then
      update public.study_days set target_seconds = private.streak_target(v_user, v_today) where user_id = v_user and day = v_today;
    end if;
  end if;
  return public.my_streak();
end;
$$;

revoke execute on function private.streak_target(uuid, date), private.sync_streak(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.set_streak_mode(text) from public, anon;
grant execute on function public.set_streak_mode(text) to authenticated;

-- Goals kept for today by the old rule, while everyone's streak takes 30 minutes: today follows the usual goal.
delete from public.daily_targets t using public.profiles p
where p.id = t.user_id and t.day >= (now() at time zone p.timezone)::date
  and private.streak_mode(t.user_id, t.day) = 'minutes';
