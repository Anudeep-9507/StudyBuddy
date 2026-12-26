-- Studying from a book with the phone locked. A locked phone goes quiet, but unlike a page that closes it says no goodbye
-- (exiting_at), so (Anudeep):
--   1. A quiet seat stays while the room's round goes on and 5 minutes more, through the break they set and 5 minutes more, and
--      for 15 minutes after their timer is over. Whoever closed StudyBuddy or logged out leaves as before.
--   2. The room's focus counts for a quiet person until the round they went quiet in is over, never more.
--   3. A host who is quiet for 5 minutes doesn't keep the others from the room's timer.
-- The app from before this migration keeps working.

-- When the round of the room's timer that ran at p_at is over: its focus, or its break. Null while the timer is off. Never
-- more than one round after p_at, whatever happens to the timer later.
create function private.round_end(r public.study_rooms, p_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select least(
    x.first + case when x.gone < 0 then interval '0' else make_interval(mins =>
      floor(x.gone / (r.focus_minutes + r.break_minutes))::integer * (r.focus_minutes + r.break_minutes)
      + case when x.gone - floor(x.gone / (r.focus_minutes + r.break_minutes)) * (r.focus_minutes + r.break_minutes) < r.focus_minutes
             then r.focus_minutes else r.focus_minutes + r.break_minutes end) end,
    p_at + make_interval(mins => greatest(r.focus_minutes, r.break_minutes)))
  from (
    select f.first, extract(epoch from greatest(p_at, r.timer_started_at) - f.first) / 60 as gone
    from (select r.timer_started_at + case when r.timer_phase = 'break' then make_interval(mins => r.break_minutes) else interval '0' end as first) f
  ) x
  where r.timer_started_at is not null;
$$;

-- When the break they took from their own timer is over.
create function private.pause_end(s public.study_sessions)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select s.paused_at + make_interval(secs => (least(greatest(coalesce((
    select (x ->> 'minutes')::numeric from jsonb_array_elements(s.segments) x
    where jsonb_typeof(x) = 'object' and x ->> 'kind' = 'pause' and jsonb_typeof(x -> 'minutes') = 'number' limit 1), 5), 0), 1440) * 60)::double precision);
$$;
revoke execute on function private.round_end(public.study_rooms, timestamptz), private.pause_end(public.study_sessions) from public;

create or replace function private.seat_taken(m public.study_room_members)
returns boolean
language sql
stable
set search_path = ''
as $$
  select m.left_at is null and case
    when m.last_seen_at > now() - interval '5 minutes' and not private.has_left(m) then true
    -- They closed StudyBuddy: out when the timer they left running is over.
    when m.exiting_at is not null then exists (
      select 1 from public.study_sessions s
      where s.user_id = m.user_id and s.ended_at is null and s.paused_at is null and private.session_end(s) > now())
    -- Quiet, without a goodbye.
    else exists (
      select 1 from public.study_sessions s
      where s.user_id = m.user_id and s.ended_at is null
        and case when s.paused_at is null then private.session_end(s) > now() - interval '15 minutes'
                 else private.pause_end(s) > now() - interval '5 minutes' end)
      or exists (
        select 1 from public.study_sessions s
        where s.user_id = m.user_id and s.local_date >= current_date - 2 and s.ended_at > now() - interval '15 minutes'
          -- Finishing it long after it ran out doesn't bring the seat back.
          and private.session_end(s) > now() - interval '15 minutes')
      or exists (
        select 1 from public.study_rooms r
        where r.id = m.room_id and private.round_end(r, m.last_seen_at) > now() - interval '5 minutes')
    end;
$$;

-- seat_ranges() now knows by itself where a quiet person's time ends, so the functions below ask for all of it.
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
begin
  -- After they closed StudyBuddy or logged out, the room's focus isn't theirs, though the seat stays some minutes. New: someone who
  -- went quiet without a goodbye has it until the end of that round.
  p_to := least(p_to, m.exiting_at,
    case when m.last_seen_at <= now() - interval '5 minutes' then greatest(m.last_seen_at, private.round_end(r, m.last_seen_at)) end);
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
  return v_ranges - tstzmultirange(tstzrange(v_session.paused_at, private.pause_end(v_session)));
end;
$$;

create or replace function private.track_seat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.left_at is null then
    perform private.add_study(old.user_id, 'room', null, private.seat_ranges(old, r, old.counted_until, now()))
    from public.study_rooms r where r.id = old.room_id;
  end if;
  new.counted_until := now();
  return new;
end;
$$;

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
    -- New: a seat that ran out before this doesn't come back because the timer starts again.
    if tg_op = 'UPDATE' and not private.seat_taken(v_seat) then
      update public.study_room_members set left_at = last_seen_at where room_id = v_seat.room_id and user_id = v_seat.user_id;
      continue;
    end if;
    perform private.add_study(v_seat.user_id, 'room', null, private.seat_ranges(v_seat, old, v_seat.counted_until, now()));
    if tg_op = 'UPDATE' then
      update public.study_room_members set counted_until = now() where room_id = v_seat.room_id and user_id = v_seat.user_id;
    elsif exists (select 1 from public.study_sessions s where s.user_id = v_seat.user_id and s.ended_at is null
                    and s.paused_at is null and s.roomed)
      and exists (select 1 from public.profiles p where p.id = v_seat.user_id) then
      -- The room closes around someone who is focusing: they get a seat elsewhere.
      delete from public.study_room_members where room_id = old.id and user_id = v_seat.user_id;
      perform private.seat_user(v_seat.user_id, old.id);
    end if;
  end loop;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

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
  where m.user_id = p_user and m.left_at is null
  for update;
  if found then
    perform private.add_study(p_user, 'room', null, private.seat_ranges(v_seat, r, v_seat.counted_until, now()))
    from public.study_rooms r where r.id = v_seat.room_id;
    update public.study_room_members set counted_until = now() where room_id = v_seat.room_id and user_id = p_user;
  end if;
end;
$$;

create or replace function private.studied_now(p_user uuid, p_from timestamptz)
returns tstzmultirange
language sql
stable
security definer
set search_path = ''
as $$
  select (private.studied(p_user, p_from, now()) + coalesce((
      select private.seat_ranges(m, r, m.counted_until, now()) from public.study_room_members m
      join public.study_rooms r on r.id = m.room_id where m.user_id = p_user and m.left_at is null), '{}'::tstzmultirange))
    * tstzmultirange(tstzrange(p_from, now()));
$$;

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
  if new.ended_at is null and new.paused_at is null and (tg_op = 'INSERT' or old.paused_at is not null) then
    -- A seat from before, whose lease ran out, isn't theirs just because a timer starts.
    update public.study_room_members set left_at = last_seen_at
    where user_id = new.user_id and left_at is null and not private.seat_taken(study_room_members);
  end if;
  if tg_op = 'INSERT' then
    v_at := new.started_at;
    new.roomed := (select p.auto_room from public.profiles p where p.id = new.user_id)
      or exists (select 1 from public.study_room_members m where m.user_id = new.user_id and m.left_at is null)
      or isempty(private.session_ranges(new, 'focus', '-infinity', 'infinity'));
  else
    v_restart := old.ended_at is null and old.paused_at is null and new.ended_at is null and new.paused_at is null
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
  new.run_started_at := case when new.ended_at is null and new.paused_at is null and new.roomed then v_at end;
  return new;
end;
$$;

create or replace function public.control_room_timer(p_room_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.study_rooms%rowtype;
  v_at   record;
begin
  select * into v_room from public.study_rooms where id = p_room_id for no key update;
  if not found or not private.in_study_room(p_room_id) then
    raise exception 'You''re not in this room any more. Join it again.' using errcode = 'P0002';
  end if;
  if v_room.owner_id is null then
    raise exception 'Everyone runs their own timer in a study hall.' using errcode = '42501';
  end if;
  if v_room.timer_by = 'host' and v_room.owner_id <> v_user and exists (
    select 1 from public.study_room_members m
    where m.room_id = p_room_id and m.user_id = v_room.owner_id and private.seat_taken(m)
      -- New: a quiet host doesn't hold up the room.
      and m.last_seen_at > now() - interval '5 minutes'
  ) then
    raise exception 'The host runs this room''s timer.' using errcode = '42501';
  end if;

  select * into v_at from private.room_phase(v_room);
  -- Two people can press the same button at once: the second press changes nothing.
  if p_action = 'start' and v_room.timer_started_at is null then
    v_room.timer_phase := 'focus';
    v_room.timer_round := 1;
    v_room.timer_started_at := now();
  elsif p_action = 'pause' and v_room.timer_started_at is not null and v_room.timer_paused_at is null then
    v_room.timer_paused_at := now();
  elsif p_action = 'resume' and v_room.timer_paused_at is not null then
    v_room.timer_started_at := v_room.timer_started_at + (now() - v_room.timer_paused_at);
    v_room.timer_paused_at := null;
  elsif p_action = 'skip' and v_room.timer_started_at is not null then
    v_room.timer_round := v_at.round + case when v_at.phase = 'break' then 1 else 0 end;
    v_room.timer_phase := case when v_at.phase = 'focus' then 'break' else 'focus' end;
    v_room.timer_started_at := now();
    v_room.timer_paused_at := null;
  elsif p_action = 'reset' and v_room.timer_started_at is not null then
    v_room.timer_phase := 'focus';
    v_room.timer_round := 1;
    v_room.timer_started_at := null;
    v_room.timer_paused_at := null;
  elsif p_action in ('start', 'pause', 'resume', 'skip', 'reset') then
    return private.room_timer(v_room);
  else
    raise exception 'Unknown timer action.' using errcode = '22023';
  end if;

  v_room.timer_version := v_room.timer_version + 1;
  update public.study_rooms
  set timer_phase = v_room.timer_phase, timer_round = v_room.timer_round, timer_started_at = v_room.timer_started_at,
      timer_paused_at = v_room.timer_paused_at, timer_version = v_room.timer_version
  where id = p_room_id;
  perform private.tell_room(p_room_id, 'timer', private.room_timer(v_room));
  perform private.tell_lobby();
  return private.room_timer(v_room);
end;
$$;

create or replace function public.exit_study_room(p_logout boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  -- The lock order is session, seat, room.
  perform 1 from public.study_sessions where user_id = v_user and ended_at is null for update;
  update public.study_room_members m
  set exiting_at = now(),
      last_seen_at = case when private.seat_taken(m) and not private.has_left(m) then now() else m.last_seen_at end
  where m.user_id = v_user and m.left_at is null;
  -- New: the others see at once that they are gone.
  perform private.tell_room(m.room_id, 'members') from public.study_room_members m where m.user_id = v_user and m.left_at is null;
end;
$$;

create or replace function public.my_study_room()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set jit = off
as $$
declare
  v_user    uuid := auth.uid();
  r         public.study_rooms%rowtype;
  v_private boolean;
  v_host    boolean;
  v_from    timestamptz;
  v_people  jsonb;
  v_events  jsonb;
  v_pair    public.room_pairs%rowtype;
  v_sprint  public.room_sprints%rowtype;
begin
  select x.* into r from public.study_rooms x where x.id = private.seat_of(v_user);
  if not found then
    return null;
  end if;
  v_private := r.privacy = 'private';
  v_host := coalesce(r.owner_id = v_user, false);
  v_from := private.day_start(v_user);

  select jsonb_agg(jsonb_build_object(
      'id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar, 'named', v.named,
      'subject', case when v.subject then coalesce(left(s.name, 60), m.subject) end,
      'note', case when v.subject then m.note end, 'joinedAt', m.joined_at,
      -- New: not heard from for a while, and until when they still count as studying with the room if their connection is gone.
      'quiet', m.last_seen_at <= now() - interval '5 minutes',
      'hereUntil', case when m.exiting_at is null and m.desk_status = 'auto' then private.round_end(r, m.last_seen_at) end,
      -- Without the right to see the clock, only what they do, for as long as this answer is fresh.
      'own', case when v.clock or o.own is null then o.own
        else jsonb_build_object('phase', o.own -> 'phase', 'until', now() + interval '5 minutes') end,
      'todaySeconds', case when v.clock then private.seconds_in(private.studied_now(m.user_id, private.day_start(m.user_id))) end,
      'streak', case when v.streak then (
        select jsonb_build_object('days', u.current_streak, 'done', exists (
          select 1 from public.study_days d where d.user_id = u.user_id and d.day = private.user_today(u.user_id) and d.status = 'completed'))
        from public.user_streaks u where u.user_id = m.user_id) end,
      'badges', case when v.streak then private.room_badges(m.user_id) else '[]'::jsonb end,
      'cheers', (select count(*) from public.room_events e where e.target_id = m.user_id and e.room_id = r.id
                   and e.kind in ('clap', 'fire', 'strong', 'wave') and e.created_at > now() - interval '3 hours'),
      'friend', case when m.user_id = v_user or v.blocked then null when v.mates then 'friends' else (
        select case when f.requester_id = v_user then 'asked' else 'asking' end from public.friendships f
        where f.status = 'pending' and (f.requester_id, f.addressee_id) in ((v_user, m.user_id), (m.user_id, v_user))) end,
      'canCheer', v.cheer and r.reactions, 'canAsk', v.ask, 'blocked', v.blocked,
      'pairWith', (
        select case when p.requester_id = m.user_id then p.addressee_id else p.requester_id end from public.room_pairs p
        where p.status = 'accepted' and p.accepted_at > now() - interval '12 hours' and m.user_id in (p.requester_id, p.addressee_id)
          and private.seat_of(case when p.requester_id = m.user_id then p.addressee_id else p.requester_id end) = r.id
        order by p.accepted_at desc limit 1),
      'daysTogether', case when m.user_id = v_user or not v.named then 0 else coalesce(d.days, 0) end)
      order by m.joined_at, m.user_id)
  into v_people
  from public.study_room_members m
  cross join lateral private.view_of(v_user, m.user_id, v_private) v
  left join public.study_sessions ss on ss.user_id = m.user_id and ss.ended_at is null and ss.started_at > now() - interval '12 hours'
  left join public.subjects s on s.id = ss.subject_id
  cross join lateral (select private.session_now(ss) as own) o
  -- The days of the last 30 on which the two of them studied in the same room at the same time.
  left join (
    select b.user_id, count(distinct a.started_at::date) as days from public.study_spans a
    join public.study_spans b on b.room_id = a.room_id and b.started_at::date = a.started_at::date and b.user_id <> a.user_id and b.started_at < a.ended_at and a.started_at < b.ended_at
      and b.ended_at > now() - interval '30 days'
    where a.user_id = v_user and a.ended_at > now() - interval '30 days'
    group by b.user_id
  ) d on d.user_id = m.user_id
  where m.room_id = r.id and private.seat_taken(m);

  with recent as materialized (
    select x.* from public.room_events x where x.room_id = r.id and x.created_at > now() - interval '1 hour'
    order by x.target_id is not distinct from v_user desc, x.id desc limit 60
  ), seen as materialized (
    select w.id, v.* from (select actor_id as id from recent union select target_id from recent where target_id is not null) w
    cross join lateral private.view_of(v_user, w.id, v_private) v
  )
  select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'at', e.created_at,
      'value', case when e.kind = 'focus' and not a.clock then null else e.value end,
      'actor', jsonb_build_object('id', e.actor_id, 'name', a.name),
      'target', case when e.target_id is not null then jsonb_build_object('id', e.target_id, 'name', t.name) end) order by e.id)
  into v_events
  from recent e
  join seen a on a.id = e.actor_id
  left join seen t on t.id = e.target_id
  where not a.blocked and not coalesce(t.blocked, false)
    and (e.kind <> 'nudge' or v_user in (e.actor_id, e.target_id))
    and (e.kind <> 'done' or a.clock) and (e.kind <> 'day' or a.streak);

  select p.* into v_pair from public.room_pairs p
  where p.status = 'accepted' and p.accepted_at > now() - interval '12 hours' and v_user in (p.requester_id, p.addressee_id)
  order by p.accepted_at desc limit 1;
  select x.* into v_sprint from public.room_sprints x
  where x.room_id = r.id and x.ends_at > now() - interval '10 minutes' order by x.starts_at desc limit 1;

  return jsonb_build_object(
    'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity, 'ownerId', r.owner_id,
    'inviteCode', case when r.invites_by = 'everyone' or v_host then r.invite_code end,
    'rules', jsonb_build_object('locked', r.locked, 'reactions', r.reactions, 'timerBy', r.timer_by, 'invitesBy', r.invites_by),
    'timer', private.room_timer(r), 'now', now(), 'members', v_people, 'events', coalesce(v_events, '[]'::jsonb),
    'today', private.room_seconds(r.id, v_from),
    'pair', case when v_pair.id is not null then (
      select jsonb_build_object('id', v_pair.id, 'with', o.id, 'seconds', private.seconds_in(
        private.studied_now(v_user, v_pair.accepted_at) * private.studied_now(o.id, v_pair.accepted_at)))
      from (select case when v_pair.requester_id = v_user then v_pair.addressee_id else v_pair.requester_id end as id) o
      where private.seat_of(o.id) = r.id) end,
    'pairAsks', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'from', p.requester_id) order by p.created_at) from public.room_pairs p
      where p.addressee_id = v_user and p.status = 'pending' and p.created_at > now() - interval '10 minutes'
        and private.seat_of(p.requester_id) = r.id), '[]'::jsonb),
    'pairAsked', coalesce((
      select jsonb_agg(p.addressee_id) from public.room_pairs p
      where p.requester_id = v_user and p.status in ('pending', 'declined') and p.created_at > now() - interval '10 minutes'), '[]'::jsonb),
    'sprint', case when v_sprint.id is not null then jsonb_build_object(
      'id', v_sprint.id, 'minutes', v_sprint.minutes, 'startsAt', v_sprint.starts_at, 'endsAt', v_sprint.ends_at,
      'finished', v_sprint.finished_at is not null,
      'people', (select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', v.name, 'avatarUrl', v.avatar, 'madeIt', p.made_it) order by v.name, p.user_id)
                 from public.room_sprint_people p cross join lateral private.view_of(v_user, p.user_id, v_private) v where p.sprint_id = v_sprint.id)) end,
    -- What the caller's next badges are counted from.
    'mine', (select jsonb_build_object(
      'streak', coalesce((select u.longest_streak from public.user_streaks u where u.user_id = v_user), 0),
      'hours', coalesce((select sum(d.study_seconds) / 3600 from public.study_days d where d.user_id = v_user), 0),
      'sprints', (select count(*) from public.room_sprint_people p where p.user_id = v_user and p.made_it))));
end;
$$;
