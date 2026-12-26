-- StudyBuddy: streaks from active study, with freezes (Anudeep, 2026-12-24).
--
-- Replaces the old streak (daily goal met and mandatory slots done), which the app worked out from daily_progress.
--
--   * A day counts once it holds 30 minutes of active study, in focus mode or a study room. The daily goal and
--     mandatory slots no longer matter to it.
--   * Everyone starts with 1 freeze and holds at most 3. Five completed days in a row earn one. A missed day uses one:
--     the streak stays but doesn't grow, and the count towards the next freeze starts over. A missed day with none
--     left ends the streak. With no streak to protect, a missed day uses nothing.
--
-- How it works:
--
--   * study_spans holds when someone was studying, as wall-clock spans written only by the triggers below, from the
--     database's own clock. A day's study is the length of the union of its spans, so a focus session run inside a
--     study room counts once, and a span across midnight splits between the two days.
--   * private.sync_streak() brings one person's streak up to date. It closes every day that has ended since the last
--     time, oldest first, under a row lock, so running it twice or from two devices changes nothing. Nobody needs a
--     scheduled job: the result is the same whether a missed day is closed at midnight or on the next visit.
--   * A day's start and end are stored when it opens, each day starting where the last one ended. Moving to another
--     time zone moves only the end of the current day, so no minute belongs to two days.
--
-- daily_progress keeps mandatory_left: the version of the app that is live when this runs still reads it.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.study_spans (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  source      text not null check (source in ('focus', 'room')),
  -- The focus session it comes from; null for a room.
  session_id  uuid references public.study_sessions (id) on delete set null,
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  check (ended_at > started_at)
);

create index study_spans_user_end_idx on public.study_spans (user_id, ended_at);
create index study_spans_session_idx on public.study_spans (session_id) where session_id is not null;

create table public.study_days (
  user_id        uuid not null references public.profiles (id) on delete cascade,
  day            date not null,
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  study_seconds  integer not null default 0 check (study_seconds >= 0),
  -- open: still running, under 30 minutes. frozen: missed, and a freeze kept the streak.
  status         text not null default 'open' check (status in ('open', 'completed', 'frozen', 'missed')),
  completed_at   timestamptz,
  freeze_earned  boolean not null default false,
  -- The streak after this day.
  streak         integer not null default 0 check (streak >= 0),
  primary key (user_id, day),
  check (ends_at >= starts_at),
  check ((status = 'completed') = (completed_at is not null))
);

create table public.user_streaks (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  current_streak   integer not null default 0 check (current_streak >= 0),
  longest_streak   integer not null default 0 check (longest_streak >= current_streak),
  freezes          smallint not null default 1 check (freezes between 0 and 3),
  -- Completed days in a row since the last freeze was earned or a day was missed.
  freeze_progress  smallint not null default 0 check (freeze_progress between 0 and 4),
  -- The day being counted; every day before it is closed.
  day              date not null
);

-- Set by the trigger below: when the timer last began to run. Null while it is paused or over.
alter table public.study_sessions add column run_started_at timestamptz;

alter table public.study_room_members
  -- What the person says they are doing. Only 'auto', which follows the room's timer, counts as study.
  add column desk_status text not null default 'auto' check (desk_status in ('auto', 'break', 'away')),
  -- Room time up to here is already in study_spans.
  add column counted_until timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- When someone was studying
-- ---------------------------------------------------------------------------

-- The planned focus or break time of a session's current run, between two moments. Mirrors computeTimer() in
-- src/lib/study-loop/timer.ts.
create or replace function private.session_ranges(s public.study_sessions, p_kind text, p_from timestamptz, p_to timestamptz)
returns tstzmultirange
language sql
stable
set search_path = ''
as $$
  with parts as (
    select x.part ->> 'kind' as kind, least((x.part ->> 'minutes')::numeric, 1440) * 60 as secs, x.n
    from jsonb_array_elements(s.segments) with ordinality as x(part, n)
    where case when jsonb_typeof(x.part) = 'object' and x.part ->> 'kind' in ('focus', 'break')
                    and jsonb_typeof(x.part -> 'minutes') = 'number'
               then (x.part ->> 'minutes')::numeric > 0 else false end
  ), laid as (
    select kind, sum(secs) over (order by n) - secs as a, sum(secs) over (order by n) as b from parts
  ), clock as (
    -- Where the timer's zero would be if it had never been paused.
    select s.started_at + make_interval(secs => s.paused_ms / 1000.0) as zero
  ), pieces as (
    select greatest(p_from, zero + make_interval(secs => a::double precision)) as a,
           least(p_to, zero + make_interval(secs => b::double precision)) as b
    from laid, clock where kind = p_kind and s.technique <> 'stopwatch'
    union all
    select greatest(p_from, zero), p_to from clock
    where p_kind = 'focus' and (s.technique = 'stopwatch' or not exists (select 1 from laid))
  )
  select coalesce(range_agg(tstzrange(a, b)) filter (where a < b), '{}'::tstzmultirange) from pieces;
$$;

-- The focus phases of a room's timer between two moments. Mirrors private.room_phase().
create or replace function private.room_focus_ranges(r public.study_rooms, p_from timestamptz, p_to timestamptz)
returns tstzmultirange
language plpgsql
stable
set search_path = ''
as $$
declare
  v_to    timestamptz := least(p_to, r.timer_paused_at);
  v_focus interval := make_interval(mins => r.focus_minutes);
  v_cycle interval := make_interval(mins => r.focus_minutes + r.break_minutes);
  v_first timestamptz := r.timer_started_at + case when r.timer_phase = 'break' then make_interval(mins => r.break_minutes) else interval '0' end;
begin
  if v_first is null or v_to <= p_from or v_to <= v_first then
    return '{}';
  end if;
  return (
    select coalesce(range_agg(tstzrange(greatest(p_from, x.a), least(v_to, x.a + v_focus)))
                      filter (where greatest(p_from, x.a) < least(v_to, x.a + v_focus)), '{}'::tstzmultirange)
    from generate_series(
      greatest(0, floor(extract(epoch from p_from - v_first) / extract(epoch from v_cycle)))::integer,
      floor(extract(epoch from v_to - v_first) / extract(epoch from v_cycle))::integer) k,
      lateral (select v_first + k * v_cycle as a) x);
end;
$$;

-- What someone in a room studied between two moments: the room's focus, except while they said they were away or on
-- a break, or were on a break of their own focus timer.
create or replace function private.seat_ranges(
  m public.study_room_members, r public.study_rooms, p_from timestamptz, p_to timestamptz)
returns tstzmultirange
language plpgsql
stable
set search_path = ''
as $$
declare
  v_ranges  tstzmultirange;
  v_session public.study_sessions%rowtype;
  v_rest    numeric;
begin
  if m.desk_status <> 'auto' or p_to <= p_from then
    return '{}';
  end if;
  v_ranges := private.room_focus_ranges(r, p_from, p_to);
  if isempty(v_ranges) then
    return v_ranges;
  end if;
  select * into v_session from public.study_sessions s where s.user_id = m.user_id and s.ended_at is null;
  if not found then
    return v_ranges;
  end if;
  if v_session.paused_at is null then
    return v_ranges - private.session_ranges(v_session, 'break', p_from, p_to);
  end if;
  -- The break they took lasts as long as they set it; a timer left paused after that doesn't hold back the room.
  select (x ->> 'minutes')::numeric into v_rest from jsonb_array_elements(v_session.segments) x
  where jsonb_typeof(x) = 'object' and x ->> 'kind' = 'pause' and jsonb_typeof(x -> 'minutes') = 'number' limit 1;
  return v_ranges - tstzmultirange(tstzrange(v_session.paused_at,
    v_session.paused_at + make_interval(secs => (least(greatest(coalesce(v_rest, 5), 0), 1440) * 60)::double precision)));
end;
$$;

-- Records study time, joining it to the span it continues.
create or replace function private.add_study(p_user uuid, p_source text, p_session uuid, p_ranges tstzmultirange)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_range tstzrange;
begin
  -- Deleting an account closes its rooms, which counts everyone's time there, the owner's too.
  if isempty(p_ranges) or not exists (select 1 from public.profiles where id = p_user) then
    return;
  end if;
  for v_range in select unnest(p_ranges) loop
    update public.study_spans set ended_at = upper(v_range)
    where user_id = p_user and source = p_source and session_id is not distinct from p_session and ended_at = lower(v_range);
    if not found then
      insert into public.study_spans (user_id, source, session_id, started_at, ended_at)
      values (p_user, p_source, p_session, lower(v_range), upper(v_range));
    end if;
  end loop;
end;
$$;

-- Counts someone's room time so far, before something changes what counts.
create or replace function private.settle_seat(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seat public.study_room_members%rowtype;
begin
  select * into v_seat from public.study_room_members m
  where m.user_id = p_user and m.left_at is null and m.last_seen_at > now() - interval '5 minutes'
  for update;
  if found then
    perform private.add_study(p_user, 'room', null, private.seat_ranges(v_seat, r, v_seat.counted_until, now()))
    from public.study_rooms r where r.id = v_seat.room_id;
    update public.study_room_members set counted_until = now() where room_id = v_seat.room_id and user_id = p_user;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The streak
-- ---------------------------------------------------------------------------

-- Everything someone studied from p_from until p_now, the running focus session included.
create or replace function private.studied(p_user uuid, p_from timestamptz, p_now timestamptz)
returns tstzmultirange
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select range_agg(tstzrange(x.started_at, x.ended_at)) from public.study_spans x
                   where x.user_id = p_user and x.ended_at > p_from), '{}'::tstzmultirange)
       + coalesce((select private.session_ranges(s, 'focus', s.run_started_at, p_now) from public.study_sessions s
                   where s.user_id = p_user and s.ended_at is null and s.run_started_at is not null), '{}'::tstzmultirange);
$$;

create or replace function private.sync_streak(p_user uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_target   constant integer := 30 * 60;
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
    select coalesce(round(sum(extract(epoch from upper(x) - lower(x)))), 0) into v_seconds
    from unnest(v_studied * tstzmultirange(tstzrange(d.starts_at, d.ends_at))) x;
    -- A restarted timer takes its time back, but not from a day that is already done.
    d.study_seconds := case when d.status = 'completed' then greatest(d.study_seconds, v_seconds) else v_seconds end;

    if d.status = 'open' and v_seconds >= c_target then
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
          freeze_earned = d.freeze_earned, streak = d.streak
      where user_id = p_user and day = d.day
        and (study_seconds, status, streak) is distinct from (d.study_seconds, d.status, d.streak);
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

-- The caller's streak, brought up to date, with the last seven days. The app calls it with every page and every five
-- minutes while it is open.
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
  return (
    select jsonb_build_object(
      'streak', s.current_streak, 'longest', s.longest_streak,
      'freezes', s.freezes, 'freezeProgress', s.freeze_progress,
      'today', s.day, 'todaySeconds', d.study_seconds, 'todayDone', d.status = 'completed',
      'totalDays', (select count(*) from public.study_days x where x.user_id = v_user and x.status = 'completed'),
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

-- Works a streak out again from the first recorded study, under the rules above. Finished sessions without spans
-- (from before this migration, or inserted by a seed) are laid out from their start, since their breaks weren't kept.
create or replace function private.rebuild_streak(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.study_spans (user_id, source, session_id, started_at, ended_at)
  select s.user_id, 'focus', s.id, s.started_at, s.started_at + make_interval(secs => s.focus_seconds)
  from public.study_sessions s
  where s.user_id = p_user and s.ended_at is not null and s.focus_seconds > 0
    and not exists (select 1 from public.study_spans x where x.session_id = s.id);

  delete from public.study_days where user_id = p_user;
  delete from public.user_streaks where user_id = p_user;
  insert into public.user_streaks (user_id, day)
  select p_user, min(x.started_at at time zone p.timezone)::date
  from public.study_spans x join public.profiles p on p.id = x.user_id
  where x.user_id = p_user and x.started_at <= now()
  having count(*) > 0;
  perform private.sync_streak(p_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Past sessions, before the triggers start watching
-- ---------------------------------------------------------------------------
update public.study_sessions set run_started_at = started_at + make_interval(secs => paused_ms / 1000.0)
where ended_at is null and paused_at is null;

insert into public.study_spans (user_id, source, session_id, started_at, ended_at)
select s.user_id, 'focus', s.id, lower(x), upper(x)
from public.study_sessions s,
  unnest(private.session_ranges(s, 'focus', s.started_at + make_interval(secs => s.paused_ms / 1000.0), s.paused_at)) x
where s.ended_at is null and s.paused_at is not null;

select private.rebuild_streak(u.user_id) from (select distinct user_id from public.study_sessions) u;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Focus mode: a run lasts from start or resume to pause, end or restart. The app's timestamps are used when they agree
-- with the database's clock, so the time matches what the timer showed; otherwise the database's clock is.
create or replace function private.track_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at       timestamptz;
  v_end      timestamptz;
  v_restart  boolean := false;
begin
  if tg_op = 'INSERT' then
    v_at := new.started_at;
  else
    v_restart := old.run_started_at is not null and new.ended_at is null and new.paused_at is null
      and new.started_at + make_interval(secs => new.paused_ms / 1000.0)
        > old.started_at + make_interval(secs => old.paused_ms / 1000.0);
    v_at := case
      when new.ended_at is not null and old.ended_at is null then new.ended_at
      when new.paused_at is not null and old.paused_at is null then new.paused_at
      when new.paused_at is null and old.paused_at is not null
        then old.paused_at + make_interval(secs => (new.paused_ms - old.paused_ms) / 1000.0)
      when v_restart then new.started_at + make_interval(secs => new.paused_ms / 1000.0)
    end;
  end if;
  if v_at is null or v_at not between now() - interval '10 seconds' and now() + interval '10 seconds' then
    v_at := now();
  end if;

  if not v_restart then
    perform private.settle_seat(new.user_id);
  end if;
  if v_restart then
    -- The clock starts over and the time on it doesn't count, except for a day it already completed. A slot is one
    -- focus stretch, so all of the session's time is on that clock.
    perform private.sync_streak(new.user_id);
    delete from public.study_spans where session_id = new.id;
  elsif tg_op = 'UPDATE' and old.run_started_at is not null then
    -- A plan that ran out to within a few seconds ran out: the last second can go missing between clocks
    -- (ranFullTime in timer.ts).
    v_end := v_at + case when new.ended_at is not null then interval '5 seconds' else interval '0' end;
    if isempty(private.session_ranges(old, 'focus', v_end, v_end + interval '1 day')) then
      v_at := v_end;
    end if;
    perform private.add_study(new.user_id, 'focus', new.id, private.session_ranges(old, 'focus', old.run_started_at, v_at));
  end if;
  new.run_started_at := case when new.ended_at is null and new.paused_at is null then v_at end;
  return new;
end;
$$;

create trigger study_sessions_track
  before insert or update of segments, technique, started_at, paused_at, paused_ms, ended_at, run_started_at
  on public.study_sessions
  for each row execute function private.track_session();

-- Study rooms: renewing the seat, leaving it or changing status counts the time since the last of those. A seat that
-- lapsed counts up to when it was last seen.
create or replace function private.track_seat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.left_at is null then
    perform private.add_study(old.user_id, 'room', null, private.seat_ranges(old, r, old.counted_until,
      case when old.last_seen_at > now() - interval '5 minutes' then now() else old.last_seen_at end))
    from public.study_rooms r where r.id = old.room_id;
  end if;
  new.counted_until := now();
  return new;
end;
$$;

create trigger study_room_members_track
  before update of last_seen_at, left_at, desk_status on public.study_room_members
  for each row execute function private.track_seat();

-- Before a room's timer changes or the room closes, everyone's time under the old timer is counted. An open tab renews
-- its seat every two minutes; someone silent for longer than three counts up to when they were last seen. A seat locked
-- by its owner's own request is skipped, since that request counts it.
create or replace function private.track_room_timer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seat public.study_room_members%rowtype;
begin
  for v_seat in
    select * from public.study_room_members m where m.room_id = old.id and m.left_at is null for update skip locked
  loop
    perform private.add_study(v_seat.user_id, 'room', null, private.seat_ranges(v_seat, old, v_seat.counted_until,
      case when v_seat.last_seen_at > now() - interval '3 minutes' then now() else v_seat.last_seen_at end));
    if tg_op = 'UPDATE' then
      update public.study_room_members set counted_until = now() where room_id = v_seat.room_id and user_id = v_seat.user_id;
    end if;
  end loop;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger study_rooms_track
  before delete or update of timer_phase, timer_started_at, timer_paused_at, focus_minutes, break_minutes on public.study_rooms
  for each row execute function private.track_room_timer();

-- A new time zone ends the current day at the new zone's midnight, or now if that has passed. Days that ended before
-- the move are closed by the old zone first. Named to run after profiles_check, which refuses unknown zones.
create or replace function private.track_timezone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_streak(new.id);
  update public.study_days d
  set ends_at = greatest(now(), (d.day + 1)::timestamp at time zone new.timezone)
  from public.user_streaks s
  where s.user_id = new.id and d.user_id = s.user_id and d.day = s.day;
  return new;
end;
$$;

create trigger profiles_track_timezone
  before update of timezone on public.profiles
  for each row when (old.timezone is distinct from new.timezone)
  execute function private.track_timezone();

-- The seat's status, said when the connection opens and when it changes. The app that was live before this migration
-- calls it without p_status, which leaves the status alone.
drop function public.keep_study_seat(uuid, boolean);
create function public.keep_study_seat(p_room_id uuid, p_announce boolean default false, p_status text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_seat public.study_room_members%rowtype;
begin
  update public.study_room_members m set last_seen_at = now(), desk_status = coalesce(p_status, m.desk_status)
  where m.room_id = p_room_id and m.user_id = v_user and private.seat_taken(m);
  if found then
    if p_announce then
      perform private.tell_room(p_room_id, 'members');
    end if;
    return 'kept';
  end if;
  select * into v_seat from public.study_room_members m where m.room_id = p_room_id and m.user_id = v_user;
  if not found then
    return 'gone';
  end if;
  -- tidy_study_rooms() ends a lapsed seat at the moment it was last seen.
  return case when v_seat.left_at is null or v_seat.left_at = v_seat.last_seen_at then 'lapsed' else 'left' end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Access: read your own, write nothing
-- ---------------------------------------------------------------------------
alter table public.study_spans  enable row level security;
alter table public.study_days   enable row level security;
alter table public.user_streaks enable row level security;

create policy "Study spans: read own" on public.study_spans for select to authenticated using (user_id = (select auth.uid()));
create policy "Study days: read own" on public.study_days for select to authenticated using (user_id = (select auth.uid()));
create policy "Streaks: read own" on public.user_streaks for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.study_spans, public.study_days, public.user_streaks from anon, authenticated;
grant select on public.study_spans, public.study_days, public.user_streaks to authenticated;
grant all on public.study_spans, public.study_days, public.user_streaks to service_role;

revoke execute on function
  private.session_ranges(public.study_sessions, text, timestamptz, timestamptz),
  private.room_focus_ranges(public.study_rooms, timestamptz, timestamptz),
  private.seat_ranges(public.study_room_members, public.study_rooms, timestamptz, timestamptz),
  private.add_study(uuid, text, uuid, tstzmultirange), private.settle_seat(uuid),
  private.studied(uuid, timestamptz, timestamptz), private.sync_streak(uuid, timestamptz), private.rebuild_streak(uuid),
  private.track_session(), private.track_seat(), private.track_room_timer(), private.track_timezone()
from public;

revoke execute on function public.my_streak(), public.keep_study_seat(uuid, boolean, text) from public, anon;
grant execute on function public.my_streak(), public.keep_study_seat(uuid, boolean, text) to authenticated;

comment on column public.plan_items.mandatory is
  'Has to be finished in full on its day and can''t be removed that day. No longer affects the streak.';
