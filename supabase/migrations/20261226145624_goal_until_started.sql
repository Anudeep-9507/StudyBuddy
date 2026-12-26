-- StudyBuddy: with the daily goal as the streak mode, a new goal counts today until today is started (Anudeep, 2026-12-26).
--
--   * Nothing studied yet: today's streak takes the new goal. Once anything was studied, or the timer is on, today keeps
--     its goal and the new one starts tomorrow, so a goal can't be lowered to save a day that is going badly.
--   * Started means any focus, also outside the study rooms where it doesn't count for the streak: the goal card counts it.
--   * With 30 minutes a day as the mode the goal makes no difference, as before.

create or replace function private.day_begun(p_user uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.study_days d where d.user_id = p_user and d.day = p_day and d.study_seconds > 0)
    or exists (
      select 1 from public.study_sessions x
      where x.user_id = p_user and x.local_date = p_day and (x.focus_seconds > 0 or x.ended_at is null)
        -- Not a slot that is only a break.
        and (x.technique = 'stopwatch' or x.segments = '[]'::jsonb or jsonb_path_exists(x.segments, '$[*] ? (@.kind == "focus")')));
$$;

-- Before a new goal is saved. sync_streak() closes the days that are over by the old goal, and adds today with it.
create or replace function private.goal_changing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.streak_modes m where m.user_id = new.id) then
    perform private.sync_streak(new.id);
    update public.study_days d
    set target_seconds = 60 * greatest(30, new.daily_goal_minutes)
    from public.user_streaks s
    where s.user_id = new.id and d.user_id = s.user_id and d.day = s.day and d.status = 'open'
      and private.streak_mode(new.id, s.day) = 'goal' and not private.day_begun(new.id, s.day);
  end if;
  return new;
end;
$$;

-- As in the granted_streak migration, with 'begun' for the app to say when a new goal counts.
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
      -- Something was studied today, or is right now: from then on a new daily goal starts tomorrow.
      'begun', private.day_begun(v_user, s.day),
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

revoke execute on function private.day_begun(uuid, date), private.goal_changing() from public, anon, authenticated;
revoke execute on function public.my_streak() from public, anon;
grant execute on function public.my_streak() to authenticated;
