-- Public rooms are joined while focusing (Anudeep, 2026-12-27), as the common room is. Private rooms are open to whoever
-- has the code, focusing or not. Everyone in another room still belongs to the common room, too (moved, in list_study_rooms).
-- Nobody loses the seat they have: this is only asked at the door.

CREATE OR REPLACE FUNCTION public.join_study_room(p_room_id uuid DEFAULT NULL::uuid, p_invite_code text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user  uuid := private.require_user();
  v_room  public.study_rooms%rowtype;
  v_code  text := nullif(lower(trim(p_invite_code)), '');
  v_seat  public.study_room_members%rowtype;
begin
  perform private.tidy_study_rooms();
  -- Before the room, which is the order every other change takes these two in.
  perform 1 from public.study_sessions where user_id = v_user and ended_at is null for update;

  select * into v_room from public.study_rooms r
  where case when p_room_id is null then r.invite_code = v_code else r.id = p_room_id end
  for no key update;
  if not found or (v_room.privacy = 'private' and v_room.invite_code is distinct from v_code
                   and v_room.owner_id <> v_user and not private.knows_study_room(v_room.id))
     or private.is_blocked(v_user, v_room.owner_id) then
    if p_room_id is null then
      raise exception 'That invite code doesn''t match a room. Check it and try again.' using errcode = 'P0002';
    end if;
    raise exception 'That room isn''t open any more. Pick another one.' using errcode = 'P0002';
  end if;
  -- The host's word on who gets in.
  select * into v_seat from public.study_room_members m where m.room_id = v_room.id and m.user_id = v_user;
  if v_seat.removed_at is not null then
    raise exception 'The host removed you from this room. Only they can let you back in.' using errcode = '42501';
  end if;
  if v_room.locked and v_room.owner_id <> v_user and v_seat.user_id is null then
    raise exception 'This room is locked. Ask the host to open it.' using errcode = '42501';
  end if;

  -- New: like the common room, other public rooms are for people who are focusing. Not asked of the host, nor of someone
  -- who lost their seat to a bad connection a moment ago and takes it back.
  if v_room.privacy = 'public' and v_room.owner_id is not null and v_room.owner_id <> v_user
     and not (v_seat.user_id is not null and (private.seat_taken(v_seat)
       or v_seat.exiting_at is null and (v_seat.left_at is null or v_seat.left_at = v_seat.last_seen_at) and v_seat.last_seen_at > now() - interval '1 hour'))
     and not exists (
       select 1 from public.study_sessions s
       where s.user_id = v_user and s.ended_at is null and private.session_now(s) is not null
         -- A break on its own is no focus.
         and not isempty(private.session_ranges(s, 'focus', '-infinity', 'infinity'))) then
    raise exception 'Start focusing first. Then you can join this room.' using errcode = '42501';
  end if;

  update public.study_sessions set roomed = true where user_id = v_user and ended_at is null and not roomed;
  if not private.take_seat(v_user, v_room.id) then
    raise exception 'This room is full. Try again when someone leaves.' using errcode = '23514';
  end if;
  return v_room.id;
end;
$function$;
