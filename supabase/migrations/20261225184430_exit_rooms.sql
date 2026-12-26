-- Leaving the rooms on the way out. After this:
--   1. Closing StudyBuddy gives the seat up a minute later, unless they come back (a reload, another tab). Logging out does it at once.
--   2. While their focus timer runs, the seat stays until it is over, as before: that time counts for the streak.
--   3. A new timer starts in the common room, unless they sit in another room now. A seat they had before they
--      closed StudyBuddy no longer counts. Only a lost connection in the middle of a timer leads back to the same room.
-- The app from before this migration keeps working.

-- When they closed StudyBuddy. Null once they are back.
alter table public.study_room_members add column exiting_at timestamptz;

create function private.has_left(m public.study_room_members)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(m.exiting_at <= now() - interval '1 minute', false);
$$;
revoke execute on function private.has_left(public.study_room_members) from public;

create or replace function private.seat_taken(m public.study_room_members)
returns boolean
language sql
stable
set search_path = ''
as $$
  select m.left_at is null and (m.last_seen_at > now() - interval '5 minutes' and not private.has_left(m) or exists (
    select 1 from public.study_sessions s
    where s.user_id = m.user_id and s.ended_at is null and s.paused_at is null
      -- Whoever closed StudyBuddy leaves when the timer is over; anyone else has some minutes to start the next.
      and private.session_end(s) > now() - case when private.has_left(m) then interval '0' else interval '5 minutes' end));
$$;

-- They are closing StudyBuddy (the page tells this on its way out), or logging out.
create function public.exit_study_room(p_logout boolean default false)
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
  set exiting_at = case when p_logout then now() - interval '1 minute' else now() end,
      last_seen_at = case when private.seat_taken(m) and not private.has_left(m) then now() else m.last_seen_at end
  where m.user_id = v_user and m.left_at is null;
  if p_logout and private.seat_of(v_user) is null then
    perform private.give_up_seat(v_user);
    perform private.tell_lobby();
  end if;
end;
$$;
revoke execute on function public.exit_study_room(boolean) from public, anon;
grant execute on function public.exit_study_room(boolean) to authenticated;

create or replace function public.keep_study_seat(p_room_id uuid, p_announce boolean default false, p_status text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_seat public.study_room_members%rowtype;
begin
  update public.study_room_members m set last_seen_at = now(), exiting_at = null, desk_status = coalesce(p_status, m.desk_status)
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
  if v_seat.removed_at is not null then
    return 'removed';
  end if;
  -- tidy_study_rooms() ends a lapsed seat at the moment it was last seen.
  return case when v_seat.left_at is null or v_seat.left_at = v_seat.last_seen_at then 'lapsed' else 'left' end;
end;
$$;

create or replace function private.take_seat(p_user uuid, p_room uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  public.study_rooms%rowtype;
  v_taken integer;
  v_new   boolean;
begin
  -- New. Before the room, which is the order starting a timer takes these two in.
  perform private.settle_focus(p_user);
  -- Not "for update": that would make anyone who only counts study in this room wait.
  select * into v_room from public.study_rooms r where r.id = p_room for no key update;
  if not found then
    return false;
  end if;
  select count(*) into v_taken from public.study_room_members m
  where m.room_id = p_room and m.user_id <> p_user and private.seat_taken(m);
  if v_taken >= v_room.capacity then
    return false;
  end if;

  perform private.give_up_seat(p_user, p_room);
  v_new := not exists (select 1 from public.study_room_members m where m.room_id = p_room and m.user_id = p_user and private.seat_taken(m));
  -- A timer left running in an empty room (everyone lost their connection) starts fresh.
  if v_taken = 0 and v_new then
    update public.study_rooms
    set timer_phase = 'focus', timer_round = 1, timer_started_at = null, timer_paused_at = null,
        timer_version = timer_version + 1
    where id = p_room and timer_started_at is not null;
  end if;

  insert into public.study_room_members as m (room_id, user_id) values (p_room, p_user)
  on conflict (room_id, user_id) do update
    set joined_at = case when private.seat_taken(m) then m.joined_at else now() end,
        desk_status = case when private.seat_taken(m) then m.desk_status else 'auto' end,
        last_seen_at = now(), left_at = null, removed_at = null, exiting_at = null;

  perform private.tell_room(p_room, 'members');
  perform private.tell_lobby();
  if v_new then
    perform private.note_moment(p_user, 'joined');
  end if;
  return true;
end;
$$;

create or replace function private.seat_user(p_user uuid, p_not uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  uuid;
  v_name  text;
  v_since timestamptz;
  v_seat  public.study_room_members%rowtype;
begin
  select s.started_at into v_since from public.study_sessions s where s.user_id = p_user and s.ended_at is null;
  select * into v_seat from public.study_room_members m where m.user_id = p_user and m.left_at is null;
  if found then
    if not private.has_left(v_seat) then
      return v_seat.room_id;
    end if;
    -- They closed StudyBuddy, and nobody has cleared the seat away yet.
    update public.study_room_members set left_at = last_seen_at where room_id = v_seat.room_id and user_id = p_user;
  end if;

  -- A lost connection in the middle of this timer: back to the room they were in. A new timer, or one that goes on after they
  -- closed StudyBuddy, starts in the common room.
  for v_room in
    select r.id from public.study_room_members m join public.study_rooms r on r.id = m.room_id
    where m.user_id = p_user and r.id is distinct from p_not and m.removed_at is null and m.exiting_at is null
      -- A seat that ran out by itself ends at the moment it was last renewed.
      and m.left_at = m.last_seen_at and m.left_at > now() - interval '3 hours'
      -- In this timer, or in the one that has just ended: a phone can be locked for a whole slot.
      and (m.left_at >= v_since or exists (select 1 from public.study_sessions s where s.user_id = p_user
             and s.ended_at > now() - interval '5 minutes' and s.started_at <= m.left_at + interval '5 minutes'))
      and (r.owner_id is null or not private.is_blocked(p_user, r.owner_id))
    order by m.last_seen_at desc
    limit 10
  loop
    if private.take_seat(p_user, v_room) then
      return v_room;
    end if;
  end loop;

  -- One at a time, so two people can't open two of them at once. The fullest one with a seat goes first: company.
  perform pg_advisory_xact_lock(hashtextextended('study-hall', 0));
  for v_room in
    select r.id from public.study_rooms r
    cross join lateral (
      select count(*) as seated, coalesce(bool_or(private.is_blocked(p_user, m.user_id)), false) as avoid
      from public.study_room_members m where m.room_id = r.id and private.seat_taken(m)) c
    where r.owner_id is null and r.id is distinct from p_not and c.seated < r.capacity and not c.avoid
    order by c.seated desc, r.created_at, r.id
  loop
    if private.take_seat(p_user, v_room) then
      return v_room;
    end if;
  end loop;

  select 'The Common Room' || case when n = 1 then '' else ' ' || n end into v_name
  from generate_series(1, (select count(*) + 1 from public.study_rooms where owner_id is null)) n
  where not exists (select 1 from public.study_rooms r
                    where r.owner_id is null and r.name = 'The Common Room' || case when n = 1 then '' else ' ' || n end)
  order by n limit 1;
  insert into public.study_rooms (owner_id, name, privacy, capacity) values (null, v_name, 'public', 20) returning id into v_room;
  perform private.take_seat(p_user, v_room);
  return v_room;
end;
$$;
