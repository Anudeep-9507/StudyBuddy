-- StudyBuddy: everyone focuses in a study room (Anudeep, 2026-12-25).
--
--   * Starting the focus timer seats the student in a room by itself: the one they are in, or were in when their
--     connection dropped; else a private room of theirs (or of a friend, where they have sat); else a study hall.
--   * A study hall is a public room without a host (owner_id is null). It has no shared timer, because everyone there
--     runs their own. A new one opens when the others are full, so there is always a seat.
--   * Focus time counts for the streak only in a room: study_sessions.roomed. It turns false when the student leaves
--     the rooms while the timer is on, or starts it with profiles.auto_room off and no seat, and true when they join
--     one. Nothing else turns it off: not a lost connection, a lapsed seat, a full room or a room that closes.
--   * While someone's timer runs they keep their seat without renewing it, since a phone with its screen off can't.
--   * Everything studied until now stays as it was counted.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
alter table public.profiles add column auto_room boolean not null default true;
alter table public.study_sessions add column roomed boolean not null default true;

alter table public.study_rooms alter column owner_id drop not null;
alter table public.study_rooms add constraint study_rooms_hall_check
  check (owner_id is not null or (privacy = 'public' and timer_started_at is null));
create index study_rooms_halls_idx on public.study_rooms (created_at) where owner_id is null;

-- Only the functions below say whether a session is in a room.
create function private.keep_roomed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.roomed := old.roomed;
  end if;
  return new;
end;
$$;

-- Named to run before study_sessions_track.
create trigger study_sessions_keep_roomed before update on public.study_sessions
  for each row when (old.roomed is distinct from new.roomed) execute function private.keep_roomed();

-- ---------------------------------------------------------------------------
-- The focus timer, seen from a room
-- ---------------------------------------------------------------------------

-- When a running session's plan is over. A stopwatch is given up on after 12 hours.
create function private.session_end(s public.study_sessions)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case when s.technique = 'stopwatch' or x.minutes is null then s.started_at + interval '12 hours'
    else s.started_at + make_interval(secs => s.paused_ms / 1000.0 + (x.minutes * 60)::double precision) end
  from (
    select sum(least((p ->> 'minutes')::numeric, 1440)) as minutes from jsonb_array_elements(s.segments) p
    where case when jsonb_typeof(p) = 'object' and p ->> 'kind' in ('focus', 'break') and jsonb_typeof(p -> 'minutes') = 'number'
               then (p ->> 'minutes')::numeric > 0 else false end
  ) x;
$$;

-- What someone's own timer is doing: {"phase": "focus" or "break", "until": when that ends}, or null when it is off, over
-- or left paused longer than the break they took.
create function private.session_now(s public.study_sessions)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_until timestamptz;
begin
  if s.id is null or s.ended_at is not null then
    return null;
  end if;
  if s.paused_at is not null then
    select s.paused_at + make_interval(secs => (least(greatest(coalesce((
      select (x ->> 'minutes')::numeric from jsonb_array_elements(s.segments) x
      where jsonb_typeof(x) = 'object' and x ->> 'kind' = 'pause' and jsonb_typeof(x -> 'minutes') = 'number' limit 1), 5), 0), 1440) * 60)::double precision)
    into v_until;
    return case when v_until > now() then jsonb_build_object('phase', 'break', 'until', v_until) end;
  end if;
  if private.session_end(s) <= now() then
    return null;
  end if;
  select upper(x) into v_until
  from unnest(private.session_ranges(s, 'focus', now(), private.session_end(s))) x where lower(x) <= now();
  if found then
    return jsonb_build_object('phase', 'focus', 'until', v_until);
  end if;
  select upper(x) into v_until
  from unnest(private.session_ranges(s, 'break', now(), private.session_end(s))) x where lower(x) <= now();
  return jsonb_build_object('phase', 'break', 'until', coalesce(v_until, private.session_end(s)));
end;
$$;

-- As before, and a seat also stays taken while its owner's timer runs.
create or replace function private.seat_taken(m public.study_room_members)
returns boolean
language sql
stable
set search_path = ''
as $$
  select m.left_at is null and (m.last_seen_at > now() - interval '5 minutes' or exists (
    select 1 from public.study_sessions s
    where s.user_id = m.user_id and s.ended_at is null and s.paused_at is null
      and private.session_end(s) > now() - interval '5 minutes'));
$$;

create or replace function private.tidy_study_rooms()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.study_room_members m set left_at = m.last_seen_at
  from (
    select s.room_id, s.user_id from public.study_room_members s
    where s.left_at is null and not private.seat_taken(s)
    for update skip locked
  ) stale
  where m.room_id = stale.room_id and m.user_id = stale.user_id;

  delete from public.study_rooms r
  using (
    select o.id from public.study_rooms o
    where o.created_at < now() - interval '7 days'
      and not exists (select 1 from public.study_room_members m
                      where m.room_id = o.id and m.last_seen_at > now() - interval '7 days')
    for update skip locked
  ) old
  where r.id = old.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Taking and giving up a seat
-- ---------------------------------------------------------------------------

-- As before, for any person: a room that closes seats people elsewhere.
drop function private.give_up_seat(uuid);
create function private.give_up_seat(p_user uuid, p_except uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  for v_room in
    update public.study_room_members set left_at = now()
    where user_id = p_user and left_at is null and room_id is distinct from p_except
    returning room_id
  loop
    -- The last one out stops the timer.
    if not exists (select 1 from public.study_room_members m where m.room_id = v_room and private.seat_taken(m)) then
      update public.study_rooms
      set timer_phase = 'focus', timer_round = 1, timer_started_at = null, timer_paused_at = null,
          timer_version = timer_version + 1
      where id = v_room and timer_started_at is not null;
    end if;
    perform private.tell_room(v_room, 'members');
  end loop;
end;
$$;

-- Seats someone in a room, out of any other. False when it is full or gone. Whether they may is up to the caller.
create function private.take_seat(p_user uuid, p_room uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  public.study_rooms%rowtype;
  v_taken integer;
begin
  select * into v_room from public.study_rooms r where r.id = p_room for update;
  if not found then
    return false;
  end if;
  select count(*) into v_taken from public.study_room_members m
  where m.room_id = p_room and m.user_id <> p_user and private.seat_taken(m);
  if v_taken >= v_room.capacity then
    return false;
  end if;

  perform private.give_up_seat(p_user, p_room);
  -- A timer left running in an empty room (everyone lost their connection) starts fresh.
  if v_taken = 0 and not exists (select 1 from public.study_room_members m
                                 where m.room_id = p_room and m.user_id = p_user and private.seat_taken(m)) then
    update public.study_rooms
    set timer_phase = 'focus', timer_round = 1, timer_started_at = null, timer_paused_at = null,
        timer_version = timer_version + 1
    where id = p_room and timer_started_at is not null;
  end if;

  insert into public.study_room_members as m (room_id, user_id) values (p_room, p_user)
  on conflict (room_id, user_id) do update
    set joined_at = case when private.seat_taken(m) then m.joined_at else now() end,
        desk_status = case when private.seat_taken(m) then m.desk_status else 'auto' end,
        last_seen_at = now(), left_at = null;

  perform private.tell_room(p_room, 'members');
  perform private.tell_lobby();
  return true;
end;
$$;

-- Finds someone a seat, in the order at the top of this file. p_not is a room that is closing.
create function private.seat_user(p_user uuid, p_not uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_name text;
begin
  select m.room_id into v_room from public.study_room_members m where m.user_id = p_user and m.left_at is null;
  if found then
    return v_room;
  end if;

  for v_room in
    select r.id from public.study_rooms r
    left join public.study_room_members m on m.room_id = r.id and m.user_id = p_user
    cross join lateral (
      -- A seat that ran out by itself ends at the moment it was last renewed.
      select coalesce(m.left_at = m.last_seen_at and m.left_at > now() - interval '3 hours', false) as dropped
    ) x
    where r.id is distinct from p_not
      and (x.dropped or (r.privacy = 'private' and (r.owner_id = p_user or (m.user_id is not null and exists (
        select 1 from public.friendships f where f.status = 'accepted'
          and (f.requester_id, f.addressee_id) in ((p_user, r.owner_id), (r.owner_id, p_user)))))))
    order by x.dropped desc, m.last_seen_at desc nulls last, r.created_at desc
    limit 10
  loop
    if private.take_seat(p_user, v_room) then
      return v_room;
    end if;
  end loop;

  -- One at a time, so two people can't open two halls at once. The fullest one with a seat goes first: company.
  perform pg_advisory_xact_lock(hashtextextended('study-hall', 0));
  for v_room in
    select r.id from public.study_rooms r
    cross join lateral (select count(*) as seated from public.study_room_members m where m.room_id = r.id and private.seat_taken(m)) c
    where r.owner_id is null and r.id is distinct from p_not and c.seated < r.capacity
    order by c.seated desc, r.created_at, r.id
  loop
    if private.take_seat(p_user, v_room) then
      return v_room;
    end if;
  end loop;

  select 'Study hall' || case when n = 1 then '' else ' ' || n end into v_name
  from generate_series(1, (select count(*) + 1 from public.study_rooms where owner_id is null)) n
  where not exists (select 1 from public.study_rooms r
                    where r.owner_id is null and r.name = 'Study hall' || case when n = 1 then '' else ' ' || n end)
  order by n limit 1;
  insert into public.study_rooms (owner_id, name, privacy, capacity) values (null, v_name, 'public', 20) returning id into v_room;
  perform private.take_seat(p_user, v_room);
  return v_room;
end;
$$;

create or replace function public.join_study_room(p_room_id uuid default null, p_invite_code text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := private.require_user();
  v_room  public.study_rooms%rowtype;
  v_code  text := nullif(lower(trim(p_invite_code)), '');
begin
  perform private.tidy_study_rooms();

  select * into v_room from public.study_rooms r
  where case when p_room_id is null then r.invite_code = v_code else r.id = p_room_id end
  for update;
  if not found or (v_room.privacy = 'private' and v_room.invite_code is distinct from v_code
                   and v_room.owner_id <> v_user and not private.knows_study_room(v_room.id)) then
    if p_room_id is null then
      raise exception 'That invite code doesn''t match a room. Check it and try again.' using errcode = 'P0002';
    end if;
    raise exception 'That room isn''t open any more. Pick another one.' using errcode = 'P0002';
  end if;

  -- Before the seat, which is the order every other change takes these two in.
  update public.study_sessions set roomed = true where user_id = v_user and ended_at is null and not roomed;
  if not private.take_seat(v_user, v_room.id) then
    raise exception 'This room is full. Try again when someone leaves.' using errcode = '23514';
  end if;
  return v_room.id;
end;
$$;

-- Leaving is the student's own choice, so a focus timer that is on stops counting for the streak until they are back.
create or replace function public.leave_study_room()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  update public.study_sessions set roomed = false where user_id = v_user and ended_at is null and roomed;
  perform private.give_up_seat(v_user);
  perform private.tidy_study_rooms();
  perform private.tell_lobby();
end;
$$;

-- As before, by the new give_up_seat().
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room uuid;
begin
  if v_user is null then
    raise exception 'Log in to delete your account.' using errcode = '42501';
  end if;
  -- Leaves the room they sit in and closes their own the usual way, so the people there see it happen.
  perform private.give_up_seat(v_user);
  for v_room in delete from public.study_rooms where owner_id = v_user returning id loop
    perform private.tell_room(v_room, 'room');
  end loop;
  delete from auth.users where id = v_user;
  perform private.tell_lobby();
end;
$$;

-- "Join a room" without picking one.
create function public.join_any_study_room()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  perform private.tidy_study_rooms();
  update public.study_sessions set roomed = true where user_id = v_user and ended_at is null and not roomed;
  return private.seat_user(v_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- The triggers
-- ---------------------------------------------------------------------------

-- As in the streak_freezes migration, except that time outside the rooms isn't recorded: run_started_at is null then.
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
    where user_id = new.user_id and left_at is null and last_seen_at <= now() - interval '5 minutes';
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

drop trigger study_sessions_track on public.study_sessions;
create trigger study_sessions_track
  before insert or update of segments, technique, started_at, paused_at, paused_ms, ended_at, run_started_at, roomed
  on public.study_sessions
  for each row execute function private.track_session();

-- Seats whoever starts or resumes focusing, and tells the room what their timer does.
create function private.seat_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.roomed and new.ended_at is null and new.paused_at is null and (tg_op = 'INSERT' or old.paused_at is not null)
     and not isempty(private.session_ranges(new, 'focus', now(), 'infinity')) then
    begin
      perform private.seat_user(new.user_id);
    exception when others then
      -- The timer starts, and counts, whatever happens to the seat.
      raise warning 'No seat for a focus session: %', sqlerrm;
    end;
  end if;
  perform private.tell_room(m.room_id, 'members') from public.study_room_members m
  where m.user_id = new.user_id and m.left_at is null;
  return null;
end;
$$;

create trigger study_sessions_seat
  after insert or update of segments, started_at, paused_at, paused_ms, ended_at on public.study_sessions
  for each row execute function private.seat_session();

-- As before, and a room that closes finds everyone who is focusing in it another seat.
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

-- As before, without sessions that never counted.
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
  where s.user_id = p_user and s.ended_at is not null and s.focus_seconds > 0 and s.roomed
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
-- What the app reads
-- ---------------------------------------------------------------------------

-- As before, with each person's own timer ("own").
create or replace function public.my_study_room()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity, 'ownerId', r.owner_id,
    'inviteCode', r.invite_code, 'timer', private.room_timer(r), 'now', now(),
    'members', (
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', split_part(trim(p.display_name), ' ', 1), 'avatarUrl', p.avatar_url,
        'subject', case when k.known then coalesce(left(s.name, 60), m.subject) end,
        'note', case when k.known then m.note end, 'joinedAt', m.joined_at, 'own', private.session_now(ss))
        order by m.joined_at, p.id)
      from public.study_room_members m
      join public.profiles p on p.id = m.user_id
      left join public.study_sessions ss on ss.user_id = m.user_id and ss.ended_at is null
        and ss.started_at > now() - interval '12 hours'
      left join public.subjects s on s.id = ss.subject_id
      cross join lateral (
        -- In a study hall people are strangers: only a friend sees more than who is there and whether they're focusing.
        select r.owner_id is not null or p.id = me.user_id or exists (
          select 1 from public.friendships f where f.status = 'accepted'
            and (f.requester_id, f.addressee_id) in ((p.id, me.user_id), (me.user_id, p.id))) as known
      ) k
      where m.room_id = r.id and private.seat_taken(m)))
  from public.study_room_members me
  join public.study_rooms r on r.id = me.room_id
  where me.user_id = (select auth.uid()) and private.seat_taken(me);
$$;

-- As before, with private rooms first.
create or replace function public.list_study_rooms()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('now', now(), 'rooms', coalesce(jsonb_agg(x.room order by x.mine_first desc, x.seated desc, x.known desc, x.created_at desc), '[]'::jsonb))
  from (
    select r.created_at, coalesce(c.seated, 0) as seated, k.known, r.privacy = 'private' as mine_first,
      jsonb_build_object(
        'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity,
        'timer', private.room_timer(r), 'mine', coalesce(r.owner_id = (select auth.uid()), false), 'hall', r.owner_id is null, 'known', k.known,
        'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb)) as room
    from public.study_rooms r
    cross join lateral (
      select coalesce(r.owner_id = (select auth.uid()), false) or private.knows_study_room(r.id) as known
    ) k
    left join lateral (
      select count(*) as seated,
        jsonb_path_query_array(jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', split_part(trim(p.display_name), ' ', 1), 'avatarUrl', p.avatar_url)
          order by m.joined_at, p.id), '$[0 to 7]') as faces
      from public.study_room_members m
      join public.profiles p on p.id = m.user_id
      where m.room_id = r.id and private.seat_taken(m)
    ) c on true
    where (select auth.uid()) is not null and (r.privacy = 'public' or k.known)
    order by r.privacy = 'private' desc, coalesce(c.seated, 0) desc, k.known desc, r.created_at desc
    limit 60
  ) x;
$$;

create or replace function public.list_study_mates()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'name', x.display_name, 'avatarUrl', x.avatar_url, 'state', x.state,
      'subject', x.subject, 'minutesToday', x.minutes, 'inRoom', x.room_id is not null,
      'roomId', case when x.open_to_me then x.room_id end,
      'roomName', case when x.open_to_me then x.room_name end)
    order by array_position(array['studying', 'break', 'away'], x.state), x.display_name, x.id), '[]'::jsonb)
  from (
    select p.id, p.display_name, p.avatar_url, r.id as room_id, r.name as room_name,
      r.privacy = 'public' or private.knows_study_room(r.id) as open_to_me,
      left(s.name, 60) as subject,
      (select coalesce(sum(d.focus_seconds), 0) / 60 from public.study_sessions d
       where d.user_id = p.id and d.local_date = private.user_today(p.id)) as minutes,
      case
        when ss.id is not null then case when ss.paused_at is null then 'studying' else 'break' end
        -- A study hall has no timer: whoever runs none of their own there is just around.
        when r.id is null or r.owner_id is null then 'away'
        when r.timer_started_at is not null and r.timer_paused_at is null
          and (select t.phase from private.room_phase(r) t) = 'break' then 'break'
        else 'studying'
      end as state
    from public.friendships f
    join public.profiles p
      on p.id = case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end
    left join public.study_sessions ss on ss.user_id = p.id and ss.ended_at is null
      and ss.started_at > now() - interval '12 hours'
    left join public.subjects s on s.id = ss.subject_id
    left join public.study_room_members m on m.user_id = p.id and private.seat_taken(m)
    left join public.study_rooms r on r.id = m.room_id
    where f.status = 'accepted' and (select auth.uid()) in (f.requester_id, f.addressee_id)
  ) x;
$$;

create or replace function public.study_room_invite(p_invite_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity, 'timer', private.room_timer(r), 'now', now(),
    'mine', coalesce(r.owner_id = (select auth.uid()), false), 'seated', private.in_study_room(r.id),
    'host', split_part(trim(h.display_name), ' ', 1),
    'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb))
  from public.study_rooms r
  left join public.profiles h on h.id = r.owner_id
  left join lateral (
    select count(*) as seated,
      jsonb_path_query_array(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', split_part(trim(p.display_name), ' ', 1), 'avatarUrl', p.avatar_url)
        order by m.joined_at, p.id), '$[0 to 7]') as faces
    from public.study_room_members m
    join public.profiles p on p.id = m.user_id
    where m.room_id = r.id and private.seat_taken(m)
  ) c on true
  where (select auth.uid()) is not null and r.invite_code = lower(trim(p_invite_code));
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
                                            'minutes', coalesce(x.study_seconds, 0) / 60, 'freezeEarned', coalesce(x.freeze_earned, false))
                         order by g.day)
        from generate_series((s.day - 6)::timestamp, s.day::timestamp, interval '1 day') g(day)
        left join public.study_days x on x.user_id = v_user and x.day = g.day::date))
    from public.user_streaks s
    join public.study_days d on d.user_id = s.user_id and d.day = s.day
    where s.user_id = v_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
revoke execute on function
  private.keep_roomed(), private.session_end(public.study_sessions), private.session_now(public.study_sessions),
  private.give_up_seat(uuid, uuid), private.take_seat(uuid, uuid), private.seat_user(uuid, uuid), private.seat_session()
from public;
revoke execute on function public.join_any_study_room() from public, anon;
grant execute on function public.join_any_study_room() to authenticated;
