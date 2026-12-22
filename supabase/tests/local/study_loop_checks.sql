-- Checks for the study loop's scheduling functions. Run by run.sh after
-- rls_checks.sql, on the same database. Every check raises on failure.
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

create or replace function pg_temp.fails(stmt text, what text) returns void
language plpgsql as $$
begin
  execute stmt;
  raise exception 'CHECK FAILED (no error): %', what;
exception
  when raise_exception then raise;
  when others then raise notice 'ok  % (%: %)', what, sqlstate, sqlerrm;
end $$;
grant execute on function pg_temp.fails(text, text) to authenticated, anon;

-- A fresh user, Dev, with a small syllabus.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000d', 'dev@example.com', '{"timezone":"Asia/Kolkata"}');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';

-- Dev keeps the five-round ladder these checks were written for.
update profiles set revision_ladder = '{1,3,7,14,30}' where id = auth.uid();
insert into subjects (id, name) values ('1d000000-0000-0000-0000-000000000001', 'Chemistry');
insert into chapters (id, subject_id, name) values
  ('2d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000001', 'Thermochemistry');
insert into topics (id, chapter_id, name) values
  ('3d000000-0000-0000-0000-000000000001', '2d000000-0000-0000-0000-000000000001', 'Enthalpy'),
  ('3d000000-0000-0000-0000-000000000002', '2d000000-0000-0000-0000-000000000001', 'Hess''s law');

-- Mark done: the topic becomes studied, but no revisions are scheduled.
select pg_temp.check(
  (select (r ->> 'already_studied')::boolean = false
      and (r ->> 'rounds')::int = 0
      and r -> 'first_due_on' = 'null'::jsonb
   from complete_topic('3d000000-0000-0000-0000-000000000001') r),
  'complete_topic schedules no revisions');
select pg_temp.check(
  (select status = 'studied' and studied_at is not null
   from topics where id = '3d000000-0000-0000-0000-000000000001'),
  'topic becomes studied');
select pg_temp.check(
  (select (r ->> 'already_studied')::boolean
   from complete_topic('3d000000-0000-0000-0000-000000000001') r),
  'second complete_topic reports already studied');

-- Adding to revision needs the subject's schedule first.
select pg_temp.fails($$select add_to_revision(array['3d000000-0000-0000-0000-000000000001'::uuid])$$,
  'add_to_revision refuses a subject without a schedule');
select pg_temp.fails($$select set_revision_schedule('1d000000-0000-0000-0000-000000000001', '{3,1}')$$,
  'schedule days must increase');
select pg_temp.fails($$select set_revision_schedule('1d000000-0000-0000-0000-000000000001', '{}')$$,
  'schedule needs at least one day');
select pg_temp.fails($$select set_revision_schedule('1d000000-0000-0000-0000-000000000001', '{0,2}')$$,
  'schedule days start at Day 1');
select set_revision_schedule('1d000000-0000-0000-0000-000000000001', '{1,3,7,14,30}');

-- Added to revision: five rounds on the subject's schedule from Dev's today.
select pg_temp.check(
  (select (r ->> 'added')::int = 1
      and (r ->> 'first_due_on')::date = private.user_today(auth.uid()) + 1
   from add_to_revision(array['3d000000-0000-0000-0000-000000000001'::uuid]) r),
  'add_to_revision schedules the topic, first round tomorrow');
select pg_temp.check(
  (select array_agg(due_on - private.user_today(auth.uid()) order by round) = '{1,3,7,14,30}'
     and bool_and(total_rounds = 5)
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'),
  'rounds fall 1, 3, 7, 14 and 30 days out');
select pg_temp.check(
  (select (r ->> 'added')::int = 0 from add_to_revision(array['3d000000-0000-0000-0000-000000000001'::uuid]) r)
  and (select count(*) = 5 from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'),
  'adding again changes nothing');

-- Un-marking in the syllabus leaves revisions alone.
select uncomplete_topic('3d000000-0000-0000-0000-000000000001');
select pg_temp.check(
  (select status = 'not_started' and studied_at is null
   from topics where id = '3d000000-0000-0000-0000-000000000001')
  and (select count(*) = 5 from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'),
  'uncomplete_topic resets the topic and keeps its rounds');
select complete_topic('3d000000-0000-0000-0000-000000000001');

-- Rounds go in order.
select pg_temp.fails(
  $$select complete_revision((select id from revisions
      where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 2))$$,
  'cannot revise round 2 before round 1');
select pg_temp.fails(
  $$select complete_revision((select id from revisions
      where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 1), 'meh')$$,
  'unknown outcome rejected');

-- Round 1 revised 3 days late (due 3 days ago): round 2 keeps its 2-day gap
-- from today, and later rounds keep their gaps too.
update revisions set due_on = due_on - 4
where topic_id = '3d000000-0000-0000-0000-000000000001';
select pg_temp.check(
  (select (r ->> 'next_round')::int = 2
      and (r ->> 'next_due_on')::date = private.user_today(auth.uid()) + 2
      and r ->> 'outcome' = 'got_it'
   from complete_revision((select id from revisions
      where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 1)) r),
  'late got_it: next round 2 days from today');
select pg_temp.check(
  (select array_agg(due_on - private.user_today(auth.uid()) order by round) = '{2,6,13,29}'
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'
     and completed_at is null),
  'later rounds keep the ladder gaps');
select pg_temp.check(
  (select status = 'revised' from topics where id = '3d000000-0000-0000-0000-000000000001'),
  'topic becomes revised');

-- Completing the same round again changes nothing.
select complete_revision((select id from revisions
  where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 1), 'shaky');
select pg_temp.check(
  (select outcome = 'got_it' from revisions
   where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 1)
  and (select due_on - private.user_today(auth.uid()) = 2 from revisions
   where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 2),
  'repeat completion is a no-op');

-- Shaky on round 2: round 3 moves to tomorrow, later rounds shift with it.
select pg_temp.check(
  (select (r ->> 'next_round')::int = 3
      and (r ->> 'next_due_on')::date = private.user_today(auth.uid()) + 1
   from complete_revision((select id from revisions
      where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 2), 'shaky') r),
  'shaky: next round tomorrow');
select pg_temp.check(
  (select array_agg(due_on - private.user_today(auth.uid()) order by round) = '{1,8,24}'
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'
     and completed_at is null),
  'shaky shifts later rounds by the same amount');

-- Last round: nothing left.
update revisions set completed_at = now(), outcome = 'got_it'
where topic_id = '3d000000-0000-0000-0000-000000000001' and round in (3, 4);
select pg_temp.check(
  (select r -> 'next_round' = 'null'::jsonb and r -> 'next_due_on' = 'null'::jsonb
   from complete_revision((select id from revisions
      where topic_id = '3d000000-0000-0000-0000-000000000001' and round = 5)) r),
  'final round reports no next round');

-- A topic added to revision before it was studied becomes studied.
insert into topics (id, chapter_id, name) values
  ('3d000000-0000-0000-0000-000000000003', '2d000000-0000-0000-0000-000000000001', 'Bond enthalpy');
select add_to_revision(array['3d000000-0000-0000-0000-000000000003'::uuid]);
select pg_temp.check(
  (select status = 'studied' and studied_at is not null from topics where id = '3d000000-0000-0000-0000-000000000003'),
  'add_to_revision marks an unstudied topic studied');

-- A custom schedule is honoured; topics already in revision keep theirs.
select set_revision_schedule('1d000000-0000-0000-0000-000000000001', '{2,5}');
select add_to_revision(array['3d000000-0000-0000-0000-000000000002'::uuid]);
select pg_temp.check(
  (select array_agg(due_on - private.user_today(auth.uid()) order by round) = '{2,5}'
     and bool_and(total_rounds = 2)
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000002'),
  'custom schedule used');
select pg_temp.check(
  (select count(*) = 5 from revisions where topic_id = '3d000000-0000-0000-0000-000000000003'),
  'earlier topics keep their rounds');

-- In progress: started but not studied, so no revisions until marked done.
insert into topics (id, chapter_id, name) values
  ('3d000000-0000-0000-0000-000000000004', '2d000000-0000-0000-0000-000000000001', 'Calorimetry');
select start_topic('3d000000-0000-0000-0000-000000000004');
select pg_temp.check(
  (select status = 'in_progress' and studied_at is null from topics where id = '3d000000-0000-0000-0000-000000000004')
  and not exists (select 1 from revisions where topic_id = '3d000000-0000-0000-0000-000000000004'),
  'start_topic marks in progress without revisions');
select pg_temp.check(
  (select (r ->> 'already_studied')::boolean = false from complete_topic('3d000000-0000-0000-0000-000000000004') r),
  'an in-progress topic can be marked done');
select pg_temp.check(
  (select status = 'studied' and studied_at is not null from topics where id = '3d000000-0000-0000-0000-000000000004'),
  'marking it done makes it studied');
select start_topic('3d000000-0000-0000-0000-000000000004');
select pg_temp.check(
  (select status = 'studied' from topics where id = '3d000000-0000-0000-0000-000000000004'),
  'start_topic leaves a studied topic alone');
commit;

-- Another user cannot touch Dev's topics or revisions.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select pg_temp.fails($$select complete_topic('3d000000-0000-0000-0000-000000000002')$$,
  'Asha cannot complete Dev''s topic');
select pg_temp.fails($$select uncomplete_topic('3d000000-0000-0000-0000-000000000002')$$,
  'Asha cannot undo Dev''s topic');
select pg_temp.fails($$select set_revision_schedule('1d000000-0000-0000-0000-000000000001', '{1,2}')$$,
  'Asha cannot change Dev''s schedule');
select pg_temp.fails($$select add_to_revision(array['3d000000-0000-0000-0000-000000000004'::uuid])$$,
  'Asha cannot add Dev''s topic to revision');
select pg_temp.fails($$select start_topic('3d000000-0000-0000-0000-000000000002')$$,
  'Asha cannot start Dev''s topic');
select pg_temp.fails(
  $$select complete_revision('00000000-0000-0000-0000-000000000000'::uuid)$$,
  'unknown revision rejected');
commit;

-- Anonymous callers cannot run the functions at all.
begin;
set local role anon;
select pg_temp.fails($$select complete_topic('3d000000-0000-0000-0000-000000000002')$$,
  'anon cannot call complete_topic');
select pg_temp.fails($$select add_to_revision(array['3d000000-0000-0000-0000-000000000002'::uuid])$$,
  'anon cannot call add_to_revision');
commit;

\o
\echo 'study loop checks passed'
