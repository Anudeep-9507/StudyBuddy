-- Empty rooms go a day after the last person left (migration empty_rooms). Rolled back at the end.
\set ON_ERROR_STOP on
begin;
create function pg_temp.check(p_ok boolean, p_what text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end; $$;
update public.study_sessions set ended_at = now() where ended_at is null;
delete from public.study_rooms;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000991', 'empty1@test.dev'), ('00000000-0000-0000-0000-000000000992', 'empty2@test.dev');
\set a '''00000000-0000-0000-0000-000000000991'''
\set b '''00000000-0000-0000-0000-000000000992'''
insert into public.study_rooms (owner_id, name, privacy, capacity, created_at) values
  (null, 'The Common Room', 'public', 20, now() - interval '9 days'), (null, 'The Common Room 2', 'public', 20, now() - interval '3 days'),
  (:a, 'Old den', 'private', 8, now() - interval '3 days'), (:a, 'Yesterday', 'public', 8, now() - interval '3 days'),
  (:a, 'Never used', 'public', 8, now() - interval '25 hours'), (:a, 'New', 'public', 8, now() - interval '23 hours'),
  (:b, 'Seated', 'public', 8, now() - interval '3 days');
insert into public.study_room_members (room_id, user_id, joined_at, last_seen_at, left_at)
  select id, :a::uuid, now() - interval '2 days', now() - interval '25 hours', now() - interval '25 hours' from public.study_rooms where name = 'Old den'
  union all select id, :a::uuid, now() - interval '2 days', now() - interval '20 hours', now() - interval '20 hours' from public.study_rooms where name = 'Yesterday'
  union all select id, :b::uuid, now() - interval '2 days', now(), null from public.study_rooms where name = 'Seated';
insert into public.study_spans (user_id, source, started_at, ended_at, room_id)
  select :a::uuid, 'room', now() - interval '26 hours', now() - interval '25 hours', id from public.study_rooms where name = 'Old den';
select private.tidy_study_rooms();
select pg_temp.check((select array_agg(name order by name) from public.study_rooms) = array['New', 'Seated', 'The Common Room', 'Yesterday'],
  'gone: empty for a day, private too, never used, a spare common room; kept: the common room, new, used today, someone in it');
select pg_temp.check((select count(*) = 1 and bool_and(room_id is null) from public.study_spans where user_id = :a), 'study time stays');
update public.study_room_members set last_seen_at = now() - interval '3 days' where left_at is null;
select private.tidy_study_rooms();
select pg_temp.check(not exists (select 1 from public.study_rooms where name = 'Seated'), 'someone who vanished three days ago doesn''t keep a room');
rollback;
