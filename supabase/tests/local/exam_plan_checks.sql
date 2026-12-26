-- Checks for the exam a student is preparing for: exam_plans. Run by run.sh.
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
  ('00000000-0000-0000-0000-000000000101', 'uma@example.com', '{"timezone":"UTC"}'),
  ('00000000-0000-0000-0000-000000000102', 'vik@example.com', '{"timezone":"UTC"}');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000101';

select pg_temp.check(not exists (select 1 from exam_plans), 'nothing until they answer');
insert into exam_plans default values;
select pg_temp.check((select name is null from exam_plans), '"Not now" is a row without an exam');

insert into exam_plans (user_id, name, exam_date, starts_on)
values ('00000000-0000-0000-0000-000000000101', 'Prelims', '2027-01-22', '2026-12-01')
on conflict (user_id) do update set name = excluded.name, exam_date = excluded.exam_date, starts_on = excluded.starts_on;
select pg_temp.check((select name = 'Prelims' and exam_date = '2027-01-22' from exam_plans), 'an exam replaces the answer');

select pg_temp.fails($$update exam_plans set exam_date = null$$, 'an exam needs a date');
select pg_temp.fails($$update exam_plans set name = '  '$$, 'an exam needs a name');
select pg_temp.fails($$update exam_plans set starts_on = '2027-02-01'$$, 'preparing starts before the exam');
select pg_temp.fails($$insert into exam_plans (user_id) values ('00000000-0000-0000-0000-000000000102')$$, 'cannot answer for someone else');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000102';
select pg_temp.check(not exists (select 1 from exam_plans), 'exams are private');
update exam_plans set name = 'Changed';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000101';
select pg_temp.check((select name = 'Prelims' from exam_plans), 'and cannot be changed by others');

-- Other aims (2026-12-24): a name and a start, with a date only when there is one.
update exam_plans set kind = 'habit', exam_date = null;
select pg_temp.check((select kind = 'habit' and exam_date is null from exam_plans), 'a habit needs no date');
select pg_temp.fails($$update exam_plans set kind = 'exam'$$, 'an exam still needs a date');
select pg_temp.fails($$update exam_plans set starts_on = null$$, 'an aim needs the day it started');
select pg_temp.fails($$update exam_plans set kind = 'hobby'$$, 'only known kinds');
update exam_plans set kind = 'skill', exam_date = '2027-03-01';
select pg_temp.check((select kind = 'skill' and exam_date = '2027-03-01' from exam_plans), 'a skill can have a date');

set local role anon;
select pg_temp.fails($$select * from exam_plans$$, 'signed-out visitors have no access');
rollback;
\o
\echo 'exam plan checks passed'
