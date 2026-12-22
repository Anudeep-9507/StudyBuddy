-- Checks for the test tracker: test_settings and tests. Run by run.sh.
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
  ('00000000-0000-0000-0000-000000000111', 'wes@example.com', '{"timezone":"UTC"}'),
  ('00000000-0000-0000-0000-000000000112', 'xia@example.com', '{"timezone":"UTC"}');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000111';

select pg_temp.check(not exists (select 1 from test_settings), 'nothing until they answer');
insert into test_settings (takes_tests) values (false);
insert into test_settings (user_id, takes_tests) values ('00000000-0000-0000-0000-000000000111', true)
on conflict (user_id) do update set takes_tests = excluded.takes_tests;
select pg_temp.check((select takes_tests from test_settings), 'a no can become a yes');

insert into subjects (id, name) values ('00000000-0000-0000-0000-0000000001a1', 'Physics');
insert into tests (name, subject_id, test_date) values ('Mock 1', '00000000-0000-0000-0000-0000000001a1', '2026-12-24');
select pg_temp.check((select not taken and score is null from tests), 'a new test is still to come');
select pg_temp.fails($$update tests set score = 60, max_score = 100$$, 'no result before it is taken');
update tests set taken = true;
select pg_temp.check((select taken from tests), 'taken without a result yet');
select pg_temp.fails($$update tests set score = 60$$, 'a score needs its total');
select pg_temp.fails($$update tests set score = 101, max_score = 100$$, 'a score cannot pass the total');
select pg_temp.fails($$update tests set score = 0, max_score = 0$$, 'the total is above zero');
update tests set score = -4.5, max_score = 200;
select pg_temp.check((select score = -4.5 from tests), 'negative marking');
select pg_temp.fails($$update tests set taken = false$$, 'un-marking has to drop the result');
select pg_temp.fails($$insert into tests (name, test_date) values ('  ', '2026-12-24')$$, 'a test needs a name');
delete from subjects;
select pg_temp.check((select subject_id is null and name = 'Mock 1' from tests), 'a test outlives its subject');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000112';
select pg_temp.check(not exists (select 1 from tests) and not exists (select 1 from test_settings), 'tests are private');
select pg_temp.fails($$insert into tests (user_id, name, test_date) values ('00000000-0000-0000-0000-000000000111', 'X', '2026-12-24')$$, 'cannot add for someone else');
update tests set name = 'Changed';
delete from tests;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000111';
select pg_temp.check((select name = 'Mock 1' from tests), 'and cannot be changed by others');

set local role anon;
select pg_temp.fails($$select * from tests$$, 'signed-out visitors have no access');
select pg_temp.fails($$select * from test_settings$$, 'nor to the answer');
rollback;
\o
\echo 'test tracker checks passed'
