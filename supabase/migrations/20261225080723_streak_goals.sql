-- StudyBuddy: streak goals (Anudeep, 2026-12-25).
--
--   * A streak goal is a number of days to take the streak to. The person picks one in the welcome screens, and the app
--     asks for the next one each time a goal is reached.
--   * streak_goals keeps one row per goal. The row without reached_on is the one being worked on; changing it changes
--     that row, and picking the next one adds a row.
--   * A goal is reached on the first completed day, after it was set, on which the streak was that long. It stays
--     reached: days can be closed long after they ended, so the streak may be over by the time anyone looks.
--   * A streak that ends leaves the goal as it is, for the next streak to reach.
--
-- my_streak() gets two more fields, "goal" and "goalsReached". Everything it already answered is unchanged, so the
-- version of the app that is live when this runs keeps working.

create table public.streak_goals (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  days        smallint not null check (days between 1 and 3650),
  set_at      timestamptz not null default now(),
  -- The day of the streak that got there. Null while it is being worked on.
  reached_on  date
);

-- One goal at a time.
create unique index streak_goals_current_idx on public.streak_goals (user_id) where reached_on is null;
create index streak_goals_user_idx on public.streak_goals (user_id, id desc);

alter table public.streak_goals enable row level security;
create policy "Streak goals: read own" on public.streak_goals for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.streak_goals from anon, authenticated;
grant select on public.streak_goals to authenticated;
grant all on public.streak_goals to service_role;

-- Marks the goal being worked on as reached, once a completed day got the streak there. Call it after sync_streak().
create or replace function private.settle_streak_goal(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.streak_goals g
  set reached_on = r.day
  from (
    select x.id, min(d.day) as day
    from public.streak_goals x
    join public.study_days d
      on d.user_id = x.user_id and d.status = 'completed' and d.completed_at >= x.set_at and d.streak >= x.days
    where x.user_id = p_user and x.reached_on is null
    group by x.id
  ) r
  where g.id = r.id;
$$;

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

-- Sets the goal, or changes the one being worked on, and answers with the streak like my_streak().
create or replace function public.set_streak_goal(p_days integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Sign in to set a streak goal.' using errcode = '42501';
  end if;
  -- Locks the person's streak, so two devices can't both add a goal.
  perform private.sync_streak(v_user);
  perform private.settle_streak_goal(v_user);
  if p_days is null or p_days not between 1 and 3650 then
    raise exception 'Pick a streak goal.' using errcode = '22023';
  end if;
  if p_days <= (select s.current_streak from public.user_streaks s where s.user_id = v_user) then
    raise exception 'Pick a goal longer than your streak.' using errcode = '22023';
  end if;
  insert into public.streak_goals (user_id, days) values (v_user, p_days)
  on conflict (user_id) where reached_on is null do update set days = excluded.days, set_at = excluded.set_at;
  return public.my_streak();
end;
$$;

revoke execute on function private.settle_streak_goal(uuid) from public, anon, authenticated;
revoke execute on function public.my_streak(), public.set_streak_goal(integer) from public, anon;
grant execute on function public.my_streak(), public.set_streak_goal(integer) to authenticated;
