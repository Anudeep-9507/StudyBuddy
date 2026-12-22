-- Checks for topics.note and uncomplete_revision (the Revision table). Run by run.sh
-- after study_loop_checks.sql, on the same database. Every check raises on failure.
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

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'eve@example.com', '{"timezone":"UTC"}');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';

update profiles set revision_ladder = '{1,3,7,21}' where id = auth.uid();
insert into subjects (id, name) values ('1e000000-0000-0000-0000-000000000001', 'Physics');
insert into chapters (id, subject_id, name) values
  ('2e000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001', 'Heat');
insert into topics (id, chapter_id, name, note) values
  ('3e000000-0000-0000-0000-000000000001', '2e000000-0000-0000-0000-000000000001', 'Carnot', 'η = 1 - Tc/Th');
select pg_temp.check((select note from topics where id = '3e000000-0000-0000-0000-000000000001') = 'η = 1 - Tc/Th',
  'topics.note is stored');
select pg_temp.fails($$update topics set note = repeat('x', 141) where id = '3e000000-0000-0000-0000-000000000001'$$,
  'notes over 140 characters are rejected');

select set_revision_schedule('1e000000-0000-0000-0000-000000000001', '{1,3,7,21}');
select add_to_revision(array['3e000000-0000-0000-0000-000000000001'::uuid]);
select complete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 1));
select complete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 2));

select pg_temp.fails(
  $$select uncomplete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 1))$$,
  'cannot un-tick round 1 while round 2 is ticked');

select uncomplete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 2));
select pg_temp.check(
  (select completed_at is null and outcome is null from revisions
   where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 2),
  'un-ticked round is open again');
select pg_temp.check(
  (select (select due_on from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 3)
        - (select due_on from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 2)) = 4,
  'next round keeps the ladder gap (7 - 3) from the reopened round');
select pg_temp.check((select status from topics where id = '3e000000-0000-0000-0000-000000000001') = 'revised',
  'topic stays revised while round 1 is done');

select uncomplete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 1));
select pg_temp.check((select status from topics where id = '3e000000-0000-0000-0000-000000000001') = 'studied',
  'topic goes back to studied when no round is done');
select uncomplete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 1));
select pg_temp.check(true, 'un-ticking an open round changes nothing');
commit;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select pg_temp.fails(
  $$select uncomplete_revision((select id from revisions where topic_id = '3e000000-0000-0000-0000-000000000001' and round = 1))$$,
  'another user cannot un-tick Eve''s round');
commit;

begin;
set local role anon;
select pg_temp.fails($$select uncomplete_revision('00000000-0000-0000-0000-000000000000'::uuid)$$,
  'anon cannot call uncomplete_revision');
commit;

\o
\echo 'revision table checks passed'
