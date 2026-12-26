-- StudyBuddy: a public room can't be left while the focus timer is on (Anudeep, 2026-12-25).
--
-- Whoever leaves their private room in the middle of a session moves on to another room, a study hall if they have no
-- other, so focusing goes on counting for the streak. Only someone who turned profiles.auto_room off can be outside.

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
    if v_focus and v_room.privacy = 'public' then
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
