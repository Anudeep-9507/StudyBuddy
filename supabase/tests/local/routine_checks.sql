-- Checks for repeating a day's schedule: copy_plan_day and the daily routine. Run by run.sh.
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
  ('00000000-0000-0000-0000-0000000000f1', 'rae@example.com', '{"timezone":"UTC"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'sam@example.com', '{"timezone":"UTC"}');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';

insert into subjects (id, name) values ('1f000000-0000-0000-0000-000000000001', 'Maths');
insert into plan_items (kind, title, plan_date, start_time, duration_minutes, subject_id, position, status, completed_at) values
  ('session', 'Algebra', '2030-01-10', '09:00', 50, '1f000000-0000-0000-0000-000000000001', 1, 'done', now()),
  ('break', 'Walk', '2030-01-10', '09:50', 10, null, 2, 'planned', null),
  ('task', 'Flashcards', '2030-01-10', null, 20, null, 3, 'planned', null);

-- Once, tomorrow.
select pg_temp.check(copy_plan_day('2030-01-10', '2030-01-11') = 3, 'copy_plan_day copies every block');
select pg_temp.check(
  (select count(*) = 3 and bool_and(status = 'planned') and bool_and(not from_routine) from plan_items where plan_date = '2030-01-11'),
  'copies are planned and not routine');
select pg_temp.check(
  (select start_time = '09:00' and duration_minutes = 50 and subject_id = '1f000000-0000-0000-0000-000000000001'
   from plan_items where plan_date = '2030-01-11' and title = 'Algebra'),
  'copies keep time, length and subject');
select copy_plan_day('2030-01-10', '2030-01-11');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-11') = 6, 'without replace, copies go alongside');
select pg_temp.check(
  (select min(position) from plan_items where plan_date = '2030-01-11' and title = 'Algebra') = 1
  and (select max(position) from plan_items where plan_date = '2030-01-11' and title = 'Algebra') = 4,
  'second copy goes after the first');
select pg_temp.check((select count(*) = 0 from plan_items where mandatory), 'blocks are not mandatory unless ticked');
update plan_items set mandatory = true where plan_date = '2030-01-10' and title = 'Algebra';
update plan_items set status = 'done', completed_at = now() where plan_date = '2030-01-11' and position = 1;
select copy_plan_day('2030-01-10', '2030-01-11', true);
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-11') = 4, 'replace clears planned blocks, keeps done');
select pg_temp.check(
  (select string_agg(title, ',') from plan_items where plan_date = '2030-01-11' and mandatory) = 'Algebra',
  'copies stay mandatory');
select pg_temp.fails($$select copy_plan_day('2030-01-10', '2030-01-10')$$, 'cannot copy a day onto itself');

-- Every day.
select pg_temp.check((fill_routine('2030-01-10', '2030-01-16') ->> 'active')::boolean = false, 'no routine yet');
select pg_temp.fails($$select set_routine('2030-02-01', '2030-01-10')$$, 'an empty day cannot be the routine');
select pg_temp.check(set_routine('2030-01-10', '2030-01-10') = 3, 'set_routine saves the day''s blocks');
select pg_temp.check((fill_routine('2030-01-10', '2030-01-16') ->> 'active')::boolean, 'routine is active');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-11') = 4, 'a day already planned is left alone');
select pg_temp.check(
  (select count(*) from plan_items where plan_date between '2030-01-12' and '2030-01-16' and from_routine) = 15,
  'routine fills each free day');
select pg_temp.check(
  (select string_agg(title, ',' order by position) from plan_items where plan_date = '2030-01-14') = 'Algebra,Walk,Flashcards',
  'routine keeps the order');
select pg_temp.check(
  (select string_agg(title, ',') from plan_items where plan_date = '2030-01-14' and mandatory) = 'Algebra',
  'routine blocks stay mandatory');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-10') = 3, 'today is not touched');

delete from plan_items where plan_date = '2030-01-13' and title = 'Walk';
select fill_routine('2030-01-11', '2030-01-17');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-13') = 2, 'deleted routine blocks stay deleted');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-17') = 3, 'routine reaches new days');
select fill_routine('2030-01-11', '2030-01-17');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-17') = 3, 'filling twice adds nothing');

-- Away for a while: only days from today on get filled.
select fill_routine('2030-01-25', '2030-01-26');
select pg_temp.check((select count(*) from plan_items where plan_date between '2030-01-18' and '2030-01-24') = 0, 'missed days are not back-filled');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-26') = 3, 'filled from today on');

-- Changing the routine replaces untouched future blocks; done ones stay.
update plan_items set status = 'done', completed_at = now() where plan_date = '2030-01-26' and title = 'Algebra';
insert into plan_items (kind, title, plan_date, position) values ('session', 'Geometry', '2030-01-25', 1);
select set_routine('2030-01-25', '2030-01-25');
select pg_temp.check(
  (select string_agg(title, ',') from plan_items where plan_date = '2030-01-26') = 'Algebra',
  'new routine clears old planned routine blocks after today, keeps done');
select fill_routine('2030-01-25', '2030-01-27');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-26') = 1, 'day with a done block is not refilled');
select pg_temp.check(
  (select string_agg(title, ',' order by position) from plan_items where plan_date = '2030-01-27') = 'Algebra,Walk,Geometry,Flashcards',
  'new routine fills');

select stop_routine('2030-01-25');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-27') = 0, 'stop clears future routine blocks');
select pg_temp.check(not exists (select 1 from routines), 'stop removes the routine');
select pg_temp.check((select count(*) from plan_items where plan_date = '2030-01-25') = 4, 'stop keeps today');

-- Mandatory blocks left on a day, for the streak.
insert into study_sessions (started_at, ended_at, focus_seconds) values ('2030-01-14 09:00+00', '2030-01-14 11:00+00', 7200);
insert into plan_items (kind, title, plan_date, mandatory, status, completed_at) values
  ('session', 'Must do', '2030-01-14', true, 'planned', null),
  ('session', 'Optional', '2030-01-14', false, 'planned', null);
delete from plan_items where plan_date = '2030-01-14' and title = 'Algebra';
select pg_temp.check((select mandatory_left = 1 and sessions = 1 and focus_minutes = 120 from daily_progress where day = '2030-01-14'),
  'an unfinished mandatory block is left');
update plan_items set status = 'skipped' where title = 'Must do';
select pg_temp.check((select mandatory_left = 1 from daily_progress where day = '2030-01-14'), 'skipping it does not count as done');
update plan_items set status = 'done', completed_at = now() where title = 'Must do';
select pg_temp.check((select mandatory_left = 0 from daily_progress where day = '2030-01-14'), 'done leaves none');

-- A routine saved before blocks could be mandatory still fills.
select set_routine('2030-01-10', '2030-01-10');
update routines set blocks = (select jsonb_agg(b - 'mandatory') from jsonb_array_elements(blocks) b);
select fill_routine('2030-02-10', '2030-02-11');
select pg_temp.check((select count(*) = 3 and not bool_or(mandatory) from plan_items where plan_date = '2030-02-11'),
  'older routines fill with ordinary blocks');
select stop_routine('2030-02-10');

-- Another student sees none of it.
select set_routine('2030-01-10', '2030-01-10');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
select pg_temp.check(not exists (select 1 from routines), 'routines are private');
select pg_temp.check((fill_routine('2030-01-10', '2030-01-12') ->> 'active')::boolean = false, 'fill is per student');
select pg_temp.check(copy_plan_day('2030-01-10', '2030-01-11') = 0, 'cannot copy another student''s day');
rollback;
\o
\echo 'routine checks passed'
