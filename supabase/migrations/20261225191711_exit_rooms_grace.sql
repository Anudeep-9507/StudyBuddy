-- What happens after someone closes StudyBuddy, logs out or loses their connection (Anudeep):
--   1. Closing and logging out both free the seat after 5 minutes, like a lost connection. It was one minute, and at once.
--   2. Those 5 minutes in the room don't count for the streak. A focus timer they left running still counts until it is over.
--   3. Once a seat is lost, the timer always seats them in the common room, never back in the room they were in.
create or replace function private.has_left(m public.study_room_members)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(m.exiting_at <= now() - interval '5 minutes', false);
$$;

-- p_logout makes no difference any more. It stays so that nothing has to be dropped.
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
end;
$$;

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
  -- New. After they closed StudyBuddy or logged out, the room's focus isn't theirs, though the seat stays some minutes.
  p_to := least(p_to, m.exiting_at);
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

create or replace function private.seat_user(p_user uuid, p_not uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  uuid;
  v_name  text;
  v_seat  public.study_room_members%rowtype;
begin
  select * into v_seat from public.study_room_members m where m.user_id = p_user and m.left_at is null;
  if found then
    if not private.has_left(v_seat) then
      return v_seat.room_id;
    end if;
    -- They closed StudyBuddy, and nobody has cleared the seat away yet.
    update public.study_room_members set left_at = last_seen_at where room_id = v_seat.room_id and user_id = p_user;
  end if;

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

create or replace function private.seat_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind  text;
  v_value integer;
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

  -- New. Finishing a timer shows they are there: a phone that was locked all slot long keeps its seat for the next one.
  if tg_op = 'UPDATE' and new.ended_at is not null and old.ended_at is null and old.paused_at is null
     and private.session_end(old) > now() - interval '5 minutes' then
    update public.study_room_members set last_seen_at = now() where user_id = new.user_id and left_at is null and exiting_at is null;
  end if;

  -- The room hears about it.
  if tg_op = 'INSERT' then
    if new.ended_at is null then
      select round(sum(case when p ->> 'kind' = 'focus' and jsonb_typeof(p -> 'minutes') = 'number' then (p ->> 'minutes')::numeric end))
      into v_value from jsonb_array_elements(new.segments) p where jsonb_typeof(p) = 'object';
      v_kind := case when isempty(private.session_ranges(new, 'focus', '-infinity', 'infinity')) then 'break' else 'focus' end;
    end if;
  elsif new.ended_at is not null and old.ended_at is null then
    select coalesce(sum(extract(epoch from x.ended_at - x.started_at)), 0) / 60 into v_value from public.study_spans x where x.session_id = new.id;
    v_kind := case when v_value >= 5 then 'done' end;
  elsif new.ended_at is null and (new.paused_at is null) <> (old.paused_at is null) then
    v_kind := case when new.paused_at is null then 'back' else 'break' end;
  end if;
  if v_kind is not null then
    begin
      perform private.note_moment(new.user_id, v_kind, v_value);
    exception when others then
      raise warning 'No news of a focus session: %', sqlerrm;
    end;
  end if;

  perform private.tell_room(m.room_id, 'members') from public.study_room_members m
  where m.user_id = new.user_id and m.left_at is null;
  -- Whoever sits in a private room sees what people in the public ones are doing.
  if (tg_op = 'INSERT' or (new.ended_at is null, new.paused_at is null) is distinct from (old.ended_at is null, old.paused_at is null))
     and exists (select 1 from public.study_room_members m join public.study_rooms r on r.id = m.room_id
                 where m.user_id = new.user_id and m.left_at is null and r.privacy = 'public') then
    perform private.tell_lobby();
  end if;
  return null;
end;
$$;
