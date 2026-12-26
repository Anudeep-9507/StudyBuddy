-- StudyBuddy: people can delete their own account from Settings (Anudeep, 2026-12-25).
--
--   * plan_items and study_sessions pointed at the account only through optional links to a subject or topic, so they
--     outlived it. They now go with the profile, like everything else a person owns.
--   * delete_my_account() deletes the caller's login. The profile goes with it, and all their data with the profile.

alter table public.plan_items
  add constraint plan_items_user_id_fkey foreign key (user_id) references public.profiles (id) on delete cascade;
alter table public.study_sessions
  add constraint study_sessions_user_id_fkey foreign key (user_id) references public.profiles (id) on delete cascade;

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
  perform private.give_up_seat();
  for v_room in delete from public.study_rooms where owner_id = v_user returning id loop
    perform private.tell_room(v_room, 'room');
  end loop;
  delete from auth.users where id = v_user;
  perform private.tell_lobby();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
