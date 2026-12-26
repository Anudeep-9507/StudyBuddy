-- The common room. After this:
--   1. The public room where a focus timer seats people is "The Common Room": whatever they study, train or work on.
--   2. A private room goes before it only for whoever sits there. Their timer keeps them in it; it never puts them there.
--   3. The room list has no order of private rooms first, and says what the people in a room are doing, as far as each lets
--      others see, so someone in a private room still sees the public one.
-- The app from before this migration keeps working.

update public.study_rooms
set name = 'The Common Room' || substr(name, length('Study hall') + 1)
where owner_id is null and name ~ '^Study hall( [0-9]+)?$';

-- Seats someone who starts to focus: the seat they have, else the room they dropped out of, else the common room.
create or replace function private.seat_user(p_user uuid, p_not uuid default null)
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

  -- Dropped by a lost connection: back to the room they were in. A private room gets nobody who isn't in it already.
  for v_room in
    select r.id from public.study_room_members m join public.study_rooms r on r.id = m.room_id
    where m.user_id = p_user and r.id is distinct from p_not and m.removed_at is null
      -- A seat that ran out by itself ends at the moment it was last renewed.
      and m.left_at = m.last_seen_at and m.left_at > now() - interval '3 hours'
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

  -- New: the room hears about it.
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

create or replace function public.list_study_rooms()
returns jsonb
language sql
stable
security definer
set search_path = ''
set jit = off
as $$
  select jsonb_build_object('now', now(), 'rooms', coalesce(jsonb_agg(x.room order by x.seated desc, x.known desc, x.created_at desc), '[]'::jsonb))
  from (
    select r.created_at, coalesce(c.seated, 0) as seated, k.known,
      jsonb_build_object(
        'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity,
        'timer', private.room_timer(r), 'mine', coalesce(r.owner_id = (select auth.uid()), false), 'hall', r.owner_id is null, 'known', k.known,
        'locked', r.locked and not k.known, 'focusing', coalesce(c.focusing, 0),
        'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb)) as room
    from public.study_rooms r
    cross join lateral (
      select coalesce(r.owner_id = (select auth.uid()), false) or private.knows_study_room(r.id) as known
    ) k
    left join lateral (
      select count(*) as seated,
        count(*) filter (where o.own ->> 'phase' = 'focus') as focusing,
        -- Whoever focuses first. Without the right to see the clock, only what they do, for as long as this answer is fresh.
        jsonb_path_query_array(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar,
            'own', case when v.clock or o.own is null then o.own
              else jsonb_build_object('phase', o.own -> 'phase', 'until', now() + interval '5 minutes') end)
          order by o.own ->> 'phase' = 'focus' desc nulls last, m.joined_at, m.user_id), '$[0 to 7]') as faces
      from public.study_room_members m
      cross join lateral private.view_of((select auth.uid()), m.user_id, r.privacy = 'private') v
      left join lateral (
        select private.session_now(s) as own from public.study_sessions s where s.user_id = m.user_id and s.ended_at is null
        order by s.started_at desc limit 1
      ) o on true
      where m.room_id = r.id and private.seat_taken(m)
    ) c on true
    where (select auth.uid()) is not null and (r.privacy = 'public' or k.known)
      and (r.owner_id is null or not private.is_blocked((select auth.uid()), r.owner_id))
      and not exists (select 1 from public.study_room_members m where m.room_id = r.id and m.user_id = (select auth.uid()) and m.removed_at is not null)
    -- Their own rooms are never cut from a long list.
    order by k.known desc, coalesce(c.seated, 0) desc, r.created_at desc
    limit 60
  ) x;
$$;
