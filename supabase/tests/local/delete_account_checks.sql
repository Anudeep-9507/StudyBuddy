-- Checks for deleting an account. Run by run.sh.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

create or replace function pg_temp.check(ok boolean, what text) returns void
language plpgsql as $$
begin
  if ok is not true then raise exception 'CHECK FAILED: %', what; end if;
  raise notice 'ok  %', what;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;

-- How many rows name this person, in every public table and column that can: a table added later is checked too.
create or replace function pg_temp.traces(p_user uuid) returns text
language plpgsql security definer as $$
declare
  c record;
  n bigint;
  found_in text := '';
begin
  for c in
    select k.table_name, k.column_name from information_schema.columns k
    join information_schema.tables t using (table_schema, table_name)
    where k.table_schema = 'public' and t.table_type = 'BASE TABLE' and k.data_type = 'uuid'
  loop
    execute format('select count(*) from public.%I where %I = $1', c.table_name, c.column_name) into n using p_user;
    if n > 0 then found_in := found_in || c.table_name || '.' || c.column_name || ' '; end if;
  end loop;
  return found_in;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000191', 'dev@example.com', '{"timezone":"UTC","display_name":"Dev"}'),
  ('00000000-0000-0000-0000-000000000192', 'eli@example.com', '{"timezone":"UTC","display_name":"Eli"}');

create temp table u as select '00000000-0000-0000-0000-000000000191'::uuid as dev, '00000000-0000-0000-0000-000000000192'::uuid as eli;
grant select on u to authenticated;

-- Both have a syllabus, a slot with a topic, one without, and focus time; Dev also has the rest.
create or replace function pg_temp.fill(p_user uuid) returns void
language plpgsql as $$
declare
  s uuid; c uuid; t uuid; p uuid; r uuid;
begin
  insert into subjects (user_id, name) values (p_user, 'Physics') returning id into s;
  insert into chapters (user_id, subject_id, name) values (p_user, s, 'Optics') returning id into c;
  insert into topics (user_id, chapter_id, name) values (p_user, c, 'Lenses') returning id into t;
  insert into revisions (user_id, topic_id, round, total_rounds, due_on) values (p_user, t, 1, 1, current_date) returning id into r;
  insert into plan_items (user_id, kind, title, plan_date, subject_id, topic_id) values (p_user, 'session', 'Lenses', current_date, s, t) returning id into p;
  insert into plan_items (user_id, kind, title, plan_date) values (p_user, 'session', 'Reading', current_date);
  insert into study_sessions (user_id, subject_id, topic_id, plan_item_id, revision_id, started_at, ended_at, focus_seconds, local_date)
    values (p_user, s, t, p, r, now() - interval '2 hours', now() - interval '1 hour', 3600, current_date);
  insert into study_sessions (user_id, started_at, local_date) values (p_user, now() - interval '5 minutes', current_date);
end $$;
select pg_temp.fill(dev), pg_temp.fill(eli) from u;
insert into daily_targets (user_id, day, goal_minutes) select dev, current_date, 60 from u;
insert into activity_log (user_id, day, kind, title) select dev, current_date, 'block_added', 'Lenses' from u;
insert into friendships (requester_id, addressee_id, status) select dev, eli, 'accepted' from u;
insert into tests (user_id, name, test_date) select dev, 'Mock', current_date from u;
select private.sync_streak(dev) from u;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000191';
select create_study_room('Dev room', 'public', 8, 25, 5);
select control_room_timer((select (my_study_room() ->> 'id')::uuid), 'start');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000192';
select join_study_room((select id from study_rooms where name = 'Dev room'));
select pg_temp.check(my_study_room() ->> 'name' = 'Dev room', 'Eli sits in Dev''s room');
commit;

select pg_temp.check((select pg_temp.traces(dev) like '%plan_items.user_id%' and pg_temp.traces(dev) like '%study_sessions.user_id%'
  and pg_temp.traces(dev) like '%user_streaks.user_id%' and pg_temp.traces(dev) like '%study_rooms.owner_id%' from u), 'Dev has data everywhere');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000191';
select delete_my_account();
commit;

select pg_temp.check((select pg_temp.traces(dev) = '' from u), 'nothing in any table names Dev any more');
select pg_temp.check((select not exists (select 1 from auth.users where id = dev) from u), 'the login is gone');
select pg_temp.check((select (select count(*) from topics where user_id = eli) = 1 and (select count(*) from plan_items where user_id = eli) = 2
  and (select count(*) from study_sessions where user_id = eli) = 2 from u), 'Eli keeps everything');
select pg_temp.check((select bool_and(r.owner_id is null) from study_room_members m join study_rooms r on r.id = m.room_id join u on u.eli = m.user_id), 'Dev''s room closed for Eli, who is focusing and gets a seat in a study hall');
select pg_temp.check((select exists (select 1 from realtime.messages where event = 'room')), 'and the room was told');

do $$
begin
  set local role anon;
  perform public.delete_my_account();
  raise exception 'CHECK FAILED: anon could call delete_my_account';
exception when insufficient_privilege then raise notice 'ok  anon cannot call it';
end $$;

\o
\echo 'All account deletion checks passed.'
