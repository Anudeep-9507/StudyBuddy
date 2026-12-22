-- StudyBuddy: virtual co-study rooms (Anudeep, 2026-12-22).
--
-- A room is a shared desk: names and avatars, what each person studies, and one focus timer. No audio or video.
--
--   * study_rooms holds the settings and the timer as timestamps. Focus and break follow each other from
--     timer_started_at, so every client works out the same clock and nothing is written when a phase ends.
--   * study_room_members holds who has a seat. A person has a seat in one room at a time. The row outlives a
--     visit, so a private room can be rejoined without its code.
--   * Who is online, and "on a break" or "away", is Realtime Presence and never stored. last_seen_at is only a
--     lease on the seat: an open tab renews it every two minutes, and a seat not renewed for five is free again.
--   * Every write goes through a function below, which checks the caller and tells the room with realtime.send().
--     Clients can't broadcast themselves, so a timer change can't be faked.

create table public.study_rooms (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid()
                      references public.profiles (id) on delete cascade,
  name              text not null check (char_length(trim(name)) between 1 and 40),
  privacy           text not null default 'public' check (privacy in ('public', 'private')),
  invite_code       text not null unique
                      default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  capacity          smallint not null default 8 check (capacity between 2 and 20),
  focus_minutes     smallint not null default 50 check (focus_minutes between 5 and 180),
  break_minutes     smallint not null default 10 check (break_minutes between 1 and 60),
  -- The phase that began at timer_started_at. Null timer_started_at: the timer hasn't been started.
  timer_phase       text not null default 'focus' check (timer_phase in ('focus', 'break')),
  timer_round       integer not null default 1 check (timer_round >= 1),
  timer_started_at  timestamptz,
  timer_paused_at   timestamptz,
  -- Goes up with every timer change, so a late message can't undo a newer one.
  timer_version     integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (timer_paused_at is null or timer_started_at is not null)
);

create index study_rooms_owner_idx on public.study_rooms (owner_id);

create table public.study_room_members (
  room_id       uuid not null references public.study_rooms (id) on delete cascade,
  user_id       uuid not null default auth.uid()
                  references public.profiles (id) on delete cascade,
  -- The desk: shown on the person's tile.
  subject       text check (char_length(subject) <= 60),
  note          text check (char_length(note) <= 80),
  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  left_at       timestamptz,
  primary key (room_id, user_id)
);

-- One seat at a time.
create unique index study_room_members_one_seat_idx on public.study_room_members (user_id)
  where left_at is null;
create index study_room_members_user_idx on public.study_room_members (user_id);

create trigger study_rooms_updated_at before update on public.study_rooms
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Whether a seat is taken right now.
create or replace function private.seat_taken(m public.study_room_members)
returns boolean
language sql
stable
set search_path = ''
as $$
  select m.left_at is null and m.last_seen_at > now() - interval '5 minutes';
$$;

create or replace function private.in_study_room(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_room_members m
    where m.room_id = p_room and m.user_id = (select auth.uid()) and private.seat_taken(m)
  );
$$;

-- Has, or once had, a seat: enough to see a private room and come back to it.
create or replace function private.knows_study_room(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_room_members m
    where m.room_id = p_room and m.user_id = (select auth.uid())
  );
$$;

-- For Realtime: is the caller seated in the room this topic ("room:<id>") belongs to?
create or replace function private.in_room_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_room_members m
    where m.user_id = (select auth.uid()) and private.seat_taken(m)
      and p_topic = 'room:' || m.room_id::text
  );
$$;

create or replace function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to use study rooms.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- Where the timer stands now: the current phase, when it began and which round it is. Mirrors roomClock()
-- in src/lib/rooms/timer.ts.
create or replace function private.room_phase(r public.study_rooms)
returns table (phase text, started_at timestamptz, round integer)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_now     timestamptz := coalesce(r.timer_paused_at, now());
  v_focus   interval := make_interval(mins => r.focus_minutes);
  v_break   interval := make_interval(mins => r.break_minutes);
  v_cycles  integer;
  v_first   interval;
begin
  phase := r.timer_phase;
  started_at := r.timer_started_at;
  round := r.timer_round;
  if started_at is null then
    return next;
    return;
  end if;
  v_cycles := greatest(0, floor(extract(epoch from v_now - started_at) / extract(epoch from v_focus + v_break)))::integer;
  started_at := started_at + v_cycles * (v_focus + v_break);
  round := round + v_cycles;
  v_first := case when phase = 'focus' then v_focus else v_break end;
  if v_now - started_at >= v_first then
    started_at := started_at + v_first;
    if phase = 'break' then
      round := round + 1;
    end if;
    phase := case when phase = 'focus' then 'break' else 'focus' end;
  end if;
  return next;
end;
$$;

create or replace function private.room_timer(r public.study_rooms)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'phase', r.timer_phase, 'round', r.timer_round, 'startedAt', r.timer_started_at,
    'pausedAt', r.timer_paused_at, 'version', r.timer_version,
    'focusMinutes', r.focus_minutes, 'breakMinutes', r.break_minutes);
$$;

-- Tells the people in a room that something changed. "members" and "room" carry no data: clients read again
-- through RLS-checked functions. "timer" carries the new timestamps, so every clock moves together.
create or replace function private.tell_room(p_room uuid, p_event text, p_payload jsonb default '{}'::jsonb)
returns void
language sql
set search_path = ''
as $$
  select realtime.send(p_payload, p_event, 'room:' || p_room::text, true);
$$;

-- Tells everyone looking at the directory to read it again.
create or replace function private.tell_lobby()
returns void
language sql
set search_path = ''
as $$
  select realtime.send('{}'::jsonb, 'changed', 'rooms:lobby', true);
$$;

-- Frees seats whose lease ran out, and deletes rooms nobody has sat in for a week. Runs when someone creates,
-- joins or leaves a room, so it needs no scheduled job. Rows someone else holds are left for the next run.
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
    where s.left_at is null and s.last_seen_at <= now() - interval '5 minutes'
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

-- Gives up the caller's seat, wherever it is, except in p_except.
create or replace function private.give_up_seat(p_except uuid default null)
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
    where user_id = auth.uid() and left_at is null and room_id is distinct from p_except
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

-- ---------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------

-- Takes a seat, by room id or by invite code. Private rooms need the code the first time. Leaves any other room.
create or replace function public.join_study_room(p_room_id uuid default null, p_invite_code text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := private.require_user();
  v_room  public.study_rooms%rowtype;
  v_taken integer;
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

  select count(*) into v_taken from public.study_room_members m
  where m.room_id = v_room.id and m.user_id <> v_user and private.seat_taken(m);
  if v_taken >= v_room.capacity then
    raise exception 'This room is full. Try again when someone leaves.' using errcode = '23514';
  end if;

  perform private.give_up_seat(v_room.id);
  -- A timer left running in an empty room (everyone lost their connection) starts fresh.
  if v_taken = 0 and not private.in_study_room(v_room.id) then
    update public.study_rooms
    set timer_phase = 'focus', timer_round = 1, timer_started_at = null, timer_paused_at = null,
        timer_version = timer_version + 1
    where id = v_room.id and timer_started_at is not null;
  end if;

  insert into public.study_room_members as m (room_id, user_id) values (v_room.id, v_user)
  on conflict (room_id, user_id) do update
    set joined_at = case when private.seat_taken(m) then m.joined_at else now() end,
        last_seen_at = now(), left_at = null;

  perform private.tell_room(v_room.id, 'members');
  perform private.tell_lobby();
  return v_room.id;
end;
$$;

create or replace function public.create_study_room(
  p_name text, p_privacy text, p_capacity integer, p_focus_minutes integer, p_break_minutes integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room uuid;
begin
  -- One at a time per person, so two quick taps can't pass the limit.
  perform 1 from public.profiles where id = v_user for no key update;
  if (select count(*) from public.study_rooms where owner_id = v_user) >= 5 then
    raise exception 'You already have 5 rooms. Close one to open another.' using errcode = '23514';
  end if;
  insert into public.study_rooms (owner_id, name, privacy, capacity, focus_minutes, break_minutes)
  values (v_user, trim(p_name), p_privacy, p_capacity, p_focus_minutes, p_break_minutes)
  returning id into v_room;
  return public.join_study_room(v_room);
end;
$$;

create or replace function public.leave_study_room()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_user();
  perform private.give_up_seat();
  perform private.tidy_study_rooms();
  perform private.tell_lobby();
end;
$$;

-- Renews the seat and says how it stands: 'kept'; 'lapsed' when the connection was lost for too long, and the app
-- then joins again; 'left' when the caller got up from it, maybe on another device; 'gone' when the room closed.
-- p_announce tells the room to read its members again, for when the subject being studied has changed.
create or replace function public.keep_study_seat(p_room_id uuid, p_announce boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_seat public.study_room_members%rowtype;
begin
  update public.study_room_members m set last_seen_at = now()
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

create or replace function public.update_desk_note(p_room_id uuid, p_subject text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  update public.study_room_members m
  set subject = nullif(trim(p_subject), ''), note = nullif(trim(p_note), ''), last_seen_at = now()
  where m.room_id = p_room_id and m.user_id = v_user and private.seat_taken(m);
  if not found then
    raise exception 'You''re not in this room any more. Join it again.' using errcode = 'P0002';
  end if;
  perform private.tell_room(p_room_id, 'members');
end;
$$;

-- start, pause, resume, skip (to the next phase) or reset. The host runs the timer; while the host isn't
-- seated, anyone in the room can.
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
  select * into v_room from public.study_rooms where id = p_room_id for update;
  if not found or not private.in_study_room(p_room_id) then
    raise exception 'You''re not in this room any more. Join it again.' using errcode = 'P0002';
  end if;
  if v_room.owner_id <> v_user and exists (
    select 1 from public.study_room_members m
    where m.room_id = p_room_id and m.user_id = v_room.owner_id and private.seat_taken(m)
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

-- The host changes the room. New focus or break lengths stop the timer, so nobody's clock jumps.
create or replace function public.update_study_room(
  p_room_id uuid, p_name text, p_privacy text, p_capacity integer, p_focus_minutes integer, p_break_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := private.require_user();
  v_room  public.study_rooms%rowtype;
  v_reset boolean;
begin
  select * into v_room from public.study_rooms where id = p_room_id and owner_id = v_user for update;
  if not found then
    raise exception 'Only the host can change this room.' using errcode = '42501';
  end if;
  if p_capacity < (select count(*) from public.study_room_members m where m.room_id = p_room_id and private.seat_taken(m)) then
    raise exception 'More people than that are in the room now. Pick a higher number of seats.' using errcode = '23514';
  end if;
  v_reset := v_room.timer_started_at is not null
    and (v_room.focus_minutes <> p_focus_minutes or v_room.break_minutes <> p_break_minutes);
  update public.study_rooms
  set name = trim(p_name), privacy = p_privacy, capacity = p_capacity,
      -- Anyone could read a public room's code, so going private takes a new one.
      invite_code = case when privacy = 'public' and p_privacy = 'private'
                      then substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) else invite_code end,
      focus_minutes = p_focus_minutes, break_minutes = p_break_minutes,
      timer_phase = case when v_reset then 'focus' else timer_phase end,
      timer_round = case when v_reset then 1 else timer_round end,
      timer_started_at = case when v_reset then null else timer_started_at end,
      timer_paused_at = case when v_reset then null else timer_paused_at end,
      timer_version = timer_version + 1
  where id = p_room_id;
  perform private.tell_room(p_room_id, 'room');
  perform private.tell_lobby();
end;
$$;

create or replace function public.close_study_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.study_rooms where id = p_room_id and owner_id = private.require_user();
  if not found then
    raise exception 'Only the host can close this room.' using errcode = '42501';
  end if;
  perform private.tell_room(p_room_id, 'room');
  perform private.tell_lobby();
end;
$$;

-- The room the caller sits in, with everyone in it, or null. People are shown by first name and avatar only.
-- The subject is the one of their running focus session, else the one they picked for their desk.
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
        'subject', coalesce(left(s.name, 60), m.subject), 'note', m.note, 'joinedAt', m.joined_at)
        order by m.joined_at, p.id)
      from public.study_room_members m
      join public.profiles p on p.id = m.user_id
      left join public.study_sessions ss on ss.user_id = m.user_id and ss.ended_at is null
        and ss.started_at > now() - interval '12 hours'
      left join public.subjects s on s.id = ss.subject_id
      where m.room_id = r.id and private.seat_taken(m)))
  from public.study_room_members me
  join public.study_rooms r on r.id = me.room_id
  where me.user_id = (select auth.uid()) and private.seat_taken(me);
$$;

-- The directory: public rooms, and private ones the caller owns or has sat in. Busiest first.
create or replace function public.list_study_rooms()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('now', now(), 'rooms', coalesce(jsonb_agg(x.room order by x.seated desc, x.known desc, x.created_at desc), '[]'::jsonb))
  from (
    select r.created_at, coalesce(c.seated, 0) as seated, k.known,
      jsonb_build_object(
        'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity,
        'timer', private.room_timer(r), 'mine', r.owner_id = (select auth.uid()), 'known', k.known,
        'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb)) as room
    from public.study_rooms r
    cross join lateral (
      select r.owner_id = (select auth.uid()) or private.knows_study_room(r.id) as known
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
    order by coalesce(c.seated, 0) desc, k.known desc, r.created_at desc
    limit 60
  ) x;
$$;

-- Accepted friends and what they are doing: "studying" and "break" from their focus session or room, "away"
-- otherwise. A private room is not named unless the caller knows it.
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
        when r.id is null then 'away'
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

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
alter table public.study_rooms        enable row level security;
alter table public.study_room_members enable row level security;

create policy "Rooms: read public and own"
  on public.study_rooms for select to authenticated
  using (privacy = 'public' or owner_id = (select auth.uid()) or private.knows_study_room(id));

create policy "Room members: read own and room mates"
  on public.study_room_members for select to authenticated
  using (user_id = (select auth.uid()) or private.in_study_room(room_id));

-- Read only: every write goes through the functions above.
revoke all on public.study_rooms, public.study_room_members from anon, authenticated;
grant select on public.study_rooms, public.study_room_members to authenticated;
grant all on public.study_rooms, public.study_room_members to service_role;

revoke execute on function
  private.seat_taken(public.study_room_members), private.in_study_room(uuid), private.knows_study_room(uuid),
  private.in_room_topic(text), private.require_user(), private.room_phase(public.study_rooms),
  private.room_timer(public.study_rooms), private.tell_room(uuid, text, jsonb), private.tell_lobby(),
  private.tidy_study_rooms(), private.give_up_seat(uuid)
from public;
-- The three the policies call.
grant execute on function private.in_study_room(uuid), private.knows_study_room(uuid), private.in_room_topic(text)
  to authenticated;

revoke execute on function
  public.join_study_room(uuid, text), public.create_study_room(text, text, integer, integer, integer),
  public.leave_study_room(), public.keep_study_seat(uuid, boolean), public.update_desk_note(uuid, text, text),
  public.control_room_timer(uuid, text), public.update_study_room(uuid, text, text, integer, integer, integer),
  public.close_study_room(uuid), public.my_study_room(), public.list_study_rooms(), public.list_study_mates()
from public, anon;
grant execute on function
  public.join_study_room(uuid, text), public.create_study_room(text, text, integer, integer, integer),
  public.leave_study_room(), public.keep_study_seat(uuid, boolean), public.update_desk_note(uuid, text, text),
  public.control_room_timer(uuid, text), public.update_study_room(uuid, text, text, integer, integer, integer),
  public.close_study_room(uuid), public.my_study_room(), public.list_study_rooms(), public.list_study_mates()
to authenticated;

-- Realtime: people seated in a room hear its broadcasts and see and share presence there. Everyone signed in
-- hears the directory's "changed" message, which carries nothing. Nobody but the database may broadcast.
create policy "Study rooms: hear the room"
  on realtime.messages for select to authenticated
  using (
    (extension in ('broadcast', 'presence') and private.in_room_topic((select realtime.topic())))
    or (extension = 'broadcast' and (select realtime.topic()) = 'rooms:lobby')
  );

create policy "Study rooms: share presence"
  on realtime.messages for insert to authenticated
  with check (extension = 'presence' and private.in_room_topic((select realtime.topic())));
