-- Invite friends to the room you're in (Anudeep, 2026-12-27). Study mates get the invite in their bell, on whatever page they
-- are, and it opens the same screen as an invite link. It lasts three hours, while the one who sent it is still in the room.
-- Nothing here is read or written directly, only through the functions below.

create table public.room_invites (
  -- New each time someone is invited again, so it is news again.
  id           uuid not null unique default gen_random_uuid(),
  room_id      uuid not null references public.study_rooms (id) on delete cascade,
  from_id      uuid not null references public.profiles (id) on delete cascade,
  to_id        uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  -- They said "not now" or came.
  answered_at  timestamptz,
  primary key (to_id, from_id, room_id),
  check (from_id <> to_id)
);
create index room_invites_from_idx on public.room_invites (from_id);
create index room_invites_room_idx on public.room_invites (room_id);
alter table public.room_invites enable row level security;
revoke all on public.room_invites from public, anon, authenticated;
grant all on public.room_invites to service_role;

-- Tells someone's own pages to read their invites again. The message carries nothing.
create function private.tell_person(p_person uuid)
returns void
language sql
set search_path = ''
as $$
  select realtime.send('{}'::jsonb, 'invites', 'person:' || p_person::text, true);
$$;

create policy "Study rooms: hear your invites"
  on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'person:' || (select auth.uid())::text);

create function public.invite_friend(p_friend uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.study_rooms%rowtype;
  v_view record;
  v_seat public.study_room_members%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('invite ' || v_user, 0));
  select * into v_room from public.study_rooms where id = private.seat_of(v_user);
  if not found then
    raise exception 'Take a seat in a room first.' using errcode = 'P0002';
  end if;
  if v_room.invites_by = 'host' and v_room.owner_id <> v_user then
    raise exception 'Only the host can invite people to this room.' using errcode = '42501';
  end if;
  select * into v_view from private.view_of(v_user, p_friend, false);
  if v_view.mates is not true then
    raise exception 'You can only invite your friends.' using errcode = '42501';
  end if;
  if not v_view.ask then
    raise exception 'They aren''t taking requests right now.' using errcode = '42501';
  end if;
  if private.seat_of(p_friend) = v_room.id then
    raise exception 'They''re in this room already.' using errcode = '23514';
  end if;
  select * into v_seat from public.study_room_members m where m.room_id = v_room.id and m.user_id = p_friend;
  if v_seat.removed_at is not null then
    raise exception 'They can''t come into this room. Only the host can let them back in.' using errcode = '42501';
  end if;
  if v_room.locked and v_seat.user_id is null and v_room.owner_id <> p_friend then
    raise exception 'This room is locked. The host has to open it first.' using errcode = '42501';
  end if;
  if (select count(*) from public.study_room_members m where m.room_id = v_room.id and private.seat_taken(m)) >= v_room.capacity then
    raise exception 'Every seat is taken. Invite them when someone leaves.' using errcode = '23514';
  end if;
  -- Also after a "not now", so nobody is asked again and again.
  if exists (select 1 from public.room_invites v where v.to_id = p_friend and v.from_id = v_user and v.created_at > now() - interval '10 minutes'
               and v.room_id = v_room.id) then
    raise exception 'You invited them a moment ago. Give them a little time.' using errcode = '23514';
  end if;
  insert into public.room_invites (room_id, from_id, to_id) values (v_room.id, v_user, p_friend)
  on conflict (to_id, from_id, room_id) do update set id = gen_random_uuid(), created_at = now(), answered_at = null;
  perform private.tell_person(p_friend);
end;
$$;

-- The invites waiting for you, newest first, one per room.
create function public.my_room_invites()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'from', i.name, 'room', i.room, 'code', i.code) order by i.created_at desc), '[]'::jsonb)
  from (
    select distinct on (v.room_id) v.id, v.created_at, w.name, r.name as room, r.invite_code as code
    from public.room_invites v
    join public.study_rooms r on r.id = v.room_id
    cross join lateral private.view_of(v.to_id, v.from_id, r.privacy = 'private') w
    where v.to_id = (select auth.uid()) and v.answered_at is null and v.created_at > now() - interval '3 hours'
      and w.mates and private.seat_of(v.from_id) = r.id and private.seat_of(v.to_id) is distinct from r.id
      and not exists (select 1 from public.study_room_members m
                      where m.room_id = r.id and m.user_id = v.to_id and (m.removed_at is not null or m.joined_at >= v.created_at))
    order by v.room_id, v.created_at desc
  ) i;
$$;

-- "Not now", or they came. Clears every invite to the room this code opens.
create function public.answer_room_invite(p_invite_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  update public.room_invites v set answered_at = now()
  from public.study_rooms r
  where r.id = v.room_id and r.invite_code = lower(trim(p_invite_code)) and v.to_id = v_user and v.answered_at is null;
  if found then
    perform private.tell_person(v_user);
  end if;
end;
$$;

create or replace function private.tidy_study_rooms()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room    uuid;
  v_deleted boolean := false;
begin
  update public.study_room_members m set left_at = m.last_seen_at
  from (
    select s.room_id, s.user_id from public.study_room_members s
    where s.left_at is null and not private.seat_taken(s)
    for update skip locked
  ) stale
  where m.room_id = stale.room_id and m.user_id = stale.user_id;

  -- A day after the last person left, not a week, and one at a time, so a room someone just walked into is looked at again.
  for v_room in
    select o.id from public.study_rooms o
    where private.is_abandoned(o)
      and (o.owner_id is not null or exists (select 1 from public.study_rooms h where h.owner_id is null and (h.created_at, h.id) < (o.created_at, o.id)))
    for update skip locked
  loop
    delete from public.study_rooms o where o.id = v_room and private.is_abandoned(o);
    v_deleted := v_deleted or found;
  end loop;
  if v_deleted then
    perform private.tell_lobby();
  end if;

  -- Yesterday's news isn't kept.
  delete from public.room_events e using (
    select o.id from public.room_events o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where e.id = old.id;
  delete from public.room_pairs p using (
    select o.id from public.room_pairs o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where p.id = old.id;
  -- New: nor are its invites.
  delete from public.room_invites v using (
    select o.id from public.room_invites o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where v.id = old.id;
end;
$$;

revoke execute on function private.tell_person(uuid) from public;
revoke execute on function public.invite_friend(uuid), public.my_room_invites(), public.answer_room_invite(text) from public, anon;
grant execute on function public.invite_friend(uuid), public.my_room_invites(), public.answer_room_invite(text) to authenticated;
