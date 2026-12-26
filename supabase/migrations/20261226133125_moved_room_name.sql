-- Whoever moved from The Common Room to another room shows up there with the name of that room (Anudeep). It is only a name:
-- a private room still needs its code or link. The app from before this migration keeps working.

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
            -- New: where they went, private rooms too (Anudeep). Left out for whoever doesn't see their name.
            'room', case when v.named then w.name end,
            'own', case when v.clock or o.own is null then o.own
              else jsonb_build_object('phase', o.own -> 'phase', 'until', now() + interval '5 minutes') end)
          order by o.own ->> 'phase' = 'focus' desc nulls last, m.joined_at, m.user_id), '$[0 to 7]') as faces
      from public.study_room_members m
      join public.study_rooms w on w.id = m.room_id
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
