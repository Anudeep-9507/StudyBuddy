-- Anudeep, 2026-12-27: no hard rules at the door. Public rooms are open to everyone again, focusing or not; whoever hasn't
-- started shows as "Not started yet". This puts back join_study_room() as it was before focus_to_join.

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
  -- New: the host's word on who gets in.
  select * into v_seat from public.study_room_members m where m.room_id = v_room.id and m.user_id = v_user;
  if v_seat.removed_at is not null then
    raise exception 'The host removed you from this room. Only they can let you back in.' using errcode = '42501';
  end if;
  if v_room.locked and v_room.owner_id <> v_user and v_seat.user_id is null then
    raise exception 'This room is locked. Ask the host to open it.' using errcode = '42501';
  end if;

  update public.study_sessions set roomed = true where user_id = v_user and ended_at is null and not roomed;
  if not private.take_seat(v_user, v_room.id) then
    raise exception 'This room is full. Try again when someone leaves.' using errcode = '23514';
  end if;
  return v_room.id;
end;
$function$;
