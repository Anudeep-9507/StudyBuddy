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

-- Mark done: five rounds on the default ladder from Dev's today.
select pg_temp.check(
  (select (r ->> 'already_studied')::boolean = false
      and (r ->> 'rounds')::int = 5
      and (r ->> 'first_due_on')::date = private.user_today(auth.uid()) + 1
   from complete_topic('3d000000-0000-0000-0000-000000000001') r),
  'complete_topic schedules 5 rounds, first tomorrow');
select pg_temp.check(
  (select array_agg(due_on - private.user_today(auth.uid()) order by round) = '{1,3,7,14,30}'
     and bool_and(total_rounds = 5)
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'),
  'rounds fall 1, 3, 7, 14 and 30 days out');
select pg_temp.check(
  (select status = 'studied' and studied_at is not null
   from topics where id = '3d000000-0000-0000-0000-000000000001'),
  'topic becomes studied');

-- Idempotent.
select pg_temp.check(
  (select (r ->> 'already_studied')::boolean
   from complete_topic('3d000000-0000-0000-0000-000000000001') r),
  'second complete_topic reports already studied');
select pg_temp.check(
  (select count(*) = 5 from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'),
  'no duplicate rounds');

-- Undo, then mark done again.
select uncomplete_topic('3d000000-0000-0000-0000-000000000001');
select pg_temp.check(
  (select status = 'not_started' and studied_at is null
   from topics where id = '3d000000-0000-0000-0000-000000000001')
  and not exists (select 1 from revisions where topic_id = '3d000000-0000-0000-0000-000000000001'),
  'uncomplete_topic resets the topic and removes open rounds');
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

-- Un-marking keeps revised rounds; marking done again continues after them.
insert into topics (id, chapter_id, name) values
  ('3d000000-0000-0000-0000-000000000003', '2d000000-0000-0000-0000-000000000001', 'Bond enthalpy');
select complete_topic('3d000000-0000-0000-0000-000000000003');
select complete_revision((select id from revisions
  where topic_id = '3d000000-0000-0000-0000-000000000003' and round = 1));
select uncomplete_topic('3d000000-0000-0000-0000-000000000003');
select pg_temp.check(
  (select array_agg(round order by round) = '{1}' and bool_and(completed_at is not null)
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000003')
  and (select status = 'not_started' from topics where id = '3d000000-0000-0000-0000-000000000003'),
  'uncomplete keeps revised rounds, drops open ones');
select pg_temp.check(
  (select (r ->> 'first_due_on')::date = private.user_today(auth.uid()) + 2
   from complete_topic('3d000000-0000-0000-0000-000000000003') r),
  'marking done again continues at round 2, gap kept');
select pg_temp.check(
  (select array_agg(round order by round) = '{2,3,4,5}'
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000003' and completed_at is null)
  and (select status = 'revised' from topics where id = '3d000000-0000-0000-0000-000000000003'),
  'rounds 2 to 5 scheduled and topic shows revised');

-- A custom ladder is honoured.
update profiles set revision_ladder = '{2,5}' where id = auth.uid();
select complete_topic('3d000000-0000-0000-0000-000000000002');
select pg_temp.check(
  (select array_agg(due_on - private.user_today(auth.uid()) order by round) = '{2,5}'
     and bool_and(total_rounds = 2)
   from revisions where topic_id = '3d000000-0000-0000-0000-000000000002'),
  'custom ladder used');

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
commit;

\o
\echo 'study loop checks passed'
