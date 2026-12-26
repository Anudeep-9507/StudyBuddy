-- Empty rooms are deleted by themselves (Anudeep), private ones too, a day after the last person left. Until now that took a
-- week and only happened when someone used the rooms. The first common room always stays. Study time and streaks are kept
-- apart from the room (study_spans), so nobody loses any.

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

  -- New: a day after the last person left, not a week, and one at a time, so a room someone just walked into is looked at again.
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
end;
$$;

-- Nobody has a seat, and the last one was given up, or the room opened, more than a day ago. Volatile, to see who came in since.
create function private.is_abandoned(r public.study_rooms)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select r.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.study_room_members m
                    where m.room_id = r.id and (m.left_at is null or m.left_at > now() - interval '24 hours'));
$$;
revoke execute on function private.is_abandoned(public.study_rooms) from public;

-- Every ten minutes, whether or not anyone is there. Skipped on a plain Postgres, which has no pg_cron (supabase/tests/local).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tidy-study-rooms', '*/10 * * * *', 'select private.tidy_study_rooms()');
  end if;
end;
$$;
