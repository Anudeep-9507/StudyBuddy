-- The Common Room is everyone's default room (Anudeep): whoever is in another room shows up there, also when they opened that
-- room first and never sat in The Common Room. So there is always one, even when nobody has used it for a week.
-- The app from before this migration keeps working.

create or replace function private.tidy_study_rooms()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.study_room_members m set left_at = m.last_seen_at
  from (
    select s.room_id, s.user_id from public.study_room_members s
    where s.left_at is null and not private.seat_taken(s)
    for update skip locked
  ) stale
  where m.room_id = stale.room_id and m.user_id = stale.user_id;

  delete from public.study_rooms r
  using (
    select o.id from public.study_rooms o
    where o.created_at < now() - interval '7 days'
      -- New: the first common room always stays.
      and (o.owner_id is not null or exists (select 1 from public.study_rooms h where h.owner_id is null and (h.created_at, h.id) < (o.created_at, o.id)))
      and not exists (select 1 from public.study_room_members m
                      where m.room_id = o.id and m.last_seen_at > now() - interval '7 days')
    for update skip locked
  ) old
  where r.id = old.id;

  -- Yesterday's news isn't kept.
  delete from public.room_events e using (
    select o.id from public.room_events o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where e.id = old.id;
  delete from public.room_pairs p using (
    select o.id from public.room_pairs o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where p.id = old.id;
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
        -- Who is in another room, but belongs here too.
        'moved', case when r.owner_id is null then jsonb_build_object(
          'count', g.gone, 'focusing', g.focusing, 'you', g.you, 'faces', coalesce(g.faces, '[]'::jsonb)) end) as room
    from public.study_rooms r
    cross join (select (select h.id from public.study_rooms h where h.owner_id is null order by h.created_at, h.id limit 1) as first) d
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
            -- Where they went, private rooms too (Anudeep). Left out for whoever doesn't see their name.
            'room', case when v.named then w.name end,
            'own', case when v.clock or o.own is null then o.own
              else jsonb_build_object('phase', o.own -> 'phase', 'until', now() + interval '5 minutes') end)
          order by o.own ->> 'phase' = 'focus' desc nulls last, m.joined_at, m.user_id), '$[0 to 7]') as faces
      from public.study_room_members m
      join public.study_rooms w on w.id = m.room_id and w.owner_id is not null
      -- As a stranger in a public room sees them, whatever room they are in now.
      cross join lateral private.view_of((select auth.uid()), m.user_id, false) v
      -- New: without a timer of their own, they do what their room's timer says.
      cross join lateral (
        select coalesce(
          (select private.session_now(s) from public.study_sessions s where s.user_id = m.user_id and s.ended_at is null
           order by s.started_at desc limit 1),
          (select jsonb_build_object('phase', t.phase, 'until',
             t.started_at + make_interval(mins => case when t.phase = 'focus' then w.focus_minutes else w.break_minutes end))
           from private.room_phase(w) t
           where w.timer_started_at is not null and w.timer_paused_at is null and m.desk_status = 'auto' and m.exiting_at is null)) as own
      ) o
      -- New: the common room they came from, or the first one when they came from outside.
      where r.owner_id is null and coalesce(m.hall_id, d.first) = r.id and m.left_at is null and private.seat_taken(m) and not v.blocked
    ) g on true
    where (select auth.uid()) is not null and (r.privacy = 'public' or k.known)
      and (r.owner_id is null or not private.is_blocked((select auth.uid()), r.owner_id))
      and not exists (select 1 from public.study_room_members m where m.room_id = r.id and m.user_id = (select auth.uid()) and m.removed_at is not null)
    -- The common room and their own rooms are never cut from a long list.
    order by r.owner_id is null desc, k.known desc, coalesce(c.seated, 0) desc, r.created_at desc
    limit 60
  ) x;
$$;

insert into public.study_rooms (owner_id, name, privacy, capacity)
select null, 'The Common Room', 'public', 20 where not exists (select 1 from public.study_rooms where owner_id is null);
