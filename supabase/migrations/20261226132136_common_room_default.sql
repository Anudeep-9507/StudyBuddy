-- The Common Room is where everyone starts (Anudeep). Nobody joins it with a button: the focus timer seats them, and closing
-- StudyBuddy takes them out. After this:
--   1. Whoever moves from it to another room still shows up there, without saying which room they are in. What others see
--      of them follows the same privacy choices as in the common room itself.
--   2. Any other room can be left, a student's own public one too. While they focus, that leads back to the common room.
-- The app from before this migration keeps working.

-- The common room they moved here from, on this visit. Null for someone who came from outside.
alter table public.study_room_members add column hall_id uuid references public.study_rooms (id) on delete set null;
create index study_room_members_hall_idx on public.study_room_members (hall_id) where left_at is null and hall_id is not null;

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
  v_hall  uuid;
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

  -- New: where they come from. It goes along when they move on again.
  if v_room.owner_id is not null then
    select case when r.owner_id is null then r.id else m.hall_id end into v_hall
    from public.study_room_members m join public.study_rooms r on r.id = m.room_id
    where m.user_id = p_user and private.seat_taken(m);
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

  insert into public.study_room_members as m (room_id, user_id, hall_id) values (p_room, p_user, v_hall)
  on conflict (room_id, user_id) do update
    set joined_at = case when private.seat_taken(m) then m.joined_at else now() end,
        desk_status = case when private.seat_taken(m) then m.desk_status else 'auto' end,
        last_seen_at = now(), left_at = null, removed_at = null, exiting_at = null, hall_id = excluded.hall_id;

  perform private.tell_room(p_room, 'members');
  perform private.tell_lobby();
  if v_new then
    perform private.note_moment(p_user, 'joined');
  end if;
  return true;
end;
$$;

create or replace function public.leave_study_room()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := private.require_user();
  v_room  public.study_rooms%rowtype;
  v_focus boolean;
begin
  if (select p.auto_room from public.profiles p where p.id = v_user) then
    select r.* into v_room from public.study_room_members m join public.study_rooms r on r.id = m.room_id
    where m.user_id = v_user and m.left_at is null;
    v_focus := v_room.id is not null and exists (
      select 1 from public.study_sessions s where s.user_id = v_user and s.ended_at is null and private.session_now(s) is not null);
    -- New: only the common room, which is where leaving any other room leads.
    if v_focus and v_room.owner_id is null then
      return;
    end if;
  else
    update public.study_sessions set roomed = false where user_id = v_user and ended_at is null and roomed;
  end if;

  perform private.give_up_seat(v_user);
  if v_focus then
    perform private.seat_user(v_user, v_room.id);
  end if;
  perform private.tidy_study_rooms();
  perform private.tell_lobby();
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
        'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb),
        -- New: who moved from this common room to another room.
        'moved', case when r.owner_id is null then jsonb_build_object(
          'count', g.gone, 'focusing', g.focusing, 'you', g.you, 'faces', coalesce(g.faces, '[]'::jsonb)) end) as room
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
    left join lateral (
      select count(*) as gone, coalesce(bool_or(m.user_id = (select auth.uid())), false) as you,
        count(*) filter (where o.own ->> 'phase' = 'focus') as focusing,
        jsonb_path_query_array(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar,
            'own', case when v.clock or o.own is null then o.own
              else jsonb_build_object('phase', o.own -> 'phase', 'until', now() + interval '5 minutes') end)
          order by o.own ->> 'phase' = 'focus' desc nulls last, m.joined_at, m.user_id), '$[0 to 7]') as faces
      from public.study_room_members m
      -- As a stranger in a public room sees them, whatever room they are in now.
      cross join lateral private.view_of((select auth.uid()), m.user_id, false) v
      left join lateral (
        select private.session_now(s) as own from public.study_sessions s where s.user_id = m.user_id and s.ended_at is null
        order by s.started_at desc limit 1
      ) o on true
      where r.owner_id is null and m.hall_id = r.id and m.left_at is null and private.seat_taken(m) and not v.blocked
    ) g on true
    where (select auth.uid()) is not null and (r.privacy = 'public' or k.known)
      and (r.owner_id is null or not private.is_blocked((select auth.uid()), r.owner_id))
      and not exists (select 1 from public.study_room_members m where m.room_id = r.id and m.user_id = (select auth.uid()) and m.removed_at is not null)
    -- The common room and their own rooms are never cut from a long list.
    order by r.owner_id is null desc, k.known desc, coalesce(c.seated, 0) desc, r.created_at desc
    limit 60
  ) x;
$$;
