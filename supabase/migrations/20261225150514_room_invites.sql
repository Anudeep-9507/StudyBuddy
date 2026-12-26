-- Room invites and study mates, live.
--  * study_room_invite() shows the room behind an invite before the student takes a seat in it.
--  * A friend request that is sent, answered or withdrawn tells the lobby, so both people see it right away.

-- The room an invite code opens, or null when there is none. Whoever has the code can join, so they may see the room's
-- name, its host and who is inside, by first name and avatar, as in the directory.
create function public.study_room_invite(p_invite_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity, 'timer', private.room_timer(r), 'now', now(),
    'mine', r.owner_id = (select auth.uid()), 'seated', private.in_study_room(r.id),
    'host', split_part(trim(h.display_name), ' ', 1),
    'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb))
  from public.study_rooms r
  join public.profiles h on h.id = r.owner_id
  left join lateral (
    select count(*) as seated,
      jsonb_path_query_array(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', split_part(trim(p.display_name), ' ', 1), 'avatarUrl', p.avatar_url)
        order by m.joined_at, p.id), '$[0 to 7]') as faces
    from public.study_room_members m
    join public.profiles p on p.id = m.user_id
    where m.room_id = r.id and private.seat_taken(m)
  ) c on true
  where (select auth.uid()) is not null and r.invite_code = lower(trim(p_invite_code));
$$;

-- The lobby's message carries nothing; each screen reads its own friends again.
create function private.tell_friends()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell_lobby();
  return null;
end;
$$;

create trigger friendships_tell
  after insert or delete or update of status on public.friendships
  for each row execute function private.tell_friends();

revoke execute on function private.tell_friends() from public;
revoke execute on function public.study_room_invite(text) from public, anon;
grant execute on function public.study_room_invite(text) to authenticated;
