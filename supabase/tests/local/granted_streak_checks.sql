-- Checks for granted streaks, with made-up numbers: the real ones aren't in this repository. Run by run.sh.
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
  begin
    execute stmt;
  exception when others then
    raise notice 'ok  % (%: %)', what, sqlstate, sqlerrm;
    return;
  end;
  raise exception 'CHECK FAILED (no error): %', what;
end $$;
grant execute on function pg_temp.fails(text, text) to authenticated, anon;

create or replace function pg_temp.as_user(p_user uuid) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;

-- Midnight in UTC some days ago, for spans and for sync_streak()'s clock.
create or replace function pg_temp.midnight(p_ago integer) returns timestamptz
language sql as $$ select ((now() at time zone 'UTC')::date - p_ago)::timestamp at time zone 'UTC' $$;

-- Studies some minutes from one in the morning, some days ago.
create or replace function pg_temp.study(p_user uuid, p_ago integer, p_minutes integer) returns void
language sql as $$
  insert into public.study_spans (user_id, source, started_at, ended_at)
  values (p_user, 'focus', pg_temp.midnight(p_ago) + interval '1 hour', pg_temp.midnight(p_ago) + interval '1 hour' + make_interval(mins => p_minutes));
$$;

-- A streak that starts some days ago, with a mode from that day on.
create or replace function pg_temp.begin_streak(p_user uuid, p_ago integer, p_mode text) returns void
language sql as $$
  delete from public.study_spans where user_id = p_user;
  delete from public.study_days where user_id = p_user;
  delete from public.user_streaks where user_id = p_user;
  delete from public.streak_modes where user_id = p_user;
  insert into public.user_streaks (user_id, day) values (p_user, (now() at time zone 'UTC')::date - p_ago);
  insert into public.streak_modes (user_id, mode, set_at, starts_on, locked_until)
  select p_user, p_mode, pg_temp.midnight(p_ago), (now() at time zone 'UTC')::date - p_ago, pg_temp.midnight(p_ago) + interval '1 month'
  where p_mode is not null;
$$;

create or replace function pg_temp.day(p_user uuid, p_ago integer) returns public.study_days
language sql as $$ select * from public.study_days where user_id = p_user and day = (now() at time zone 'UTC')::date - p_ago $$;


-- A streak whose days have had these minutes, the last one yesterday. The daily goal is 100 minutes.
create or replace function pg_temp.week(p_user uuid, p_mode text, variadic p_minutes integer[]) returns void
language plpgsql as $$
declare n integer := cardinality(p_minutes);
begin
  perform pg_temp.begin_streak(p_user, n, p_mode);
  for i in 1..n loop
    if p_minutes[i] > 0 then perform pg_temp.study(p_user, n + 1 - i, p_minutes[i]); end if;
  end loop;
  perform private.sync_streak(p_user);
end $$;
-- Its days as letters, oldest first: Completed, Granted, Frozen, Missed, - for none.
create or replace function pg_temp.letters(p_user uuid, p_days integer) returns text
language sql as $$
  select string_agg(case when d.granted then 'G' else coalesce(upper(left(d.status, 1)), '-') end, '' order by n desc)
  from generate_series(1, p_days) n left join public.study_days d on d.user_id = p_user and d.day = (now() at time zone 'UTC')::date - n;
$$;

insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-000000000161', 'quin@example.com', '{"timezone":"UTC"}');
\set quin '''00000000-0000-0000-0000-000000000161'''
update public.profiles set daily_goal_minutes = 100 where id = :quin;

begin;
select pg_temp.week(:quin, 'goal', 99);
select pg_temp.check((pg_temp.day(:quin, 1)).status = 'missed', 'without numbers nothing is granted');
rollback;

insert into private.streak_grants (share, per_month) values (0.9, 1);

begin;
select pg_temp.week(:quin, 'goal', 100, 90);
select pg_temp.check(pg_temp.letters(:quin, 2) = 'CG', 'close enough is granted');
select pg_temp.check((select current_streak = 2 and freezes = 1 and freeze_progress = 2 from public.user_streaks where user_id = :quin), 'it counts, and uses no freeze');
select pg_temp.as_user(:quin);
select pg_temp.check((my_streak() -> 'days' -> 5 ->> 'granted')::boolean and not (my_streak() -> 'days' -> 4 ->> 'granted')::boolean, 'the app hears which day it was');
select pg_temp.check(my_streak()::text not like '%0.9%' and not my_streak() ? 'grantsLeft', 'and nothing of the numbers');
select private.sync_streak(:quin);
select pg_temp.check((select current_streak = 2 from public.user_streaks where user_id = :quin), 'looking again changes nothing');
select private.rebuild_streak(:quin);
select pg_temp.check(pg_temp.letters(:quin, 2) = 'CG', 'nor does working it out again');
rollback;

begin;
select pg_temp.week(:quin, 'goal', 100, 89);
select pg_temp.check(pg_temp.letters(:quin, 2) = 'CF', 'less than that is a missed day');
rollback;

begin;
select pg_temp.week(:quin, 'minutes', 100, 29);
select pg_temp.check(pg_temp.letters(:quin, 2) = 'CF', 'only with the daily goal as the mode');
rollback;

begin;
select pg_temp.begin_streak(:quin, 0, 'goal');
insert into public.study_spans (user_id, source, started_at, ended_at) values (:quin, 'focus', pg_temp.midnight(0), pg_temp.midnight(0) + interval '95 minutes');
select private.sync_streak(:quin, pg_temp.midnight(-1) - interval '1 second');
select pg_temp.check((pg_temp.day(:quin, 0)).status = 'open', 'nothing is granted before the day is over');
select private.sync_streak(:quin, pg_temp.midnight(-1));
select pg_temp.check((pg_temp.day(:quin, 0)).granted, 'and it is the moment it is');
rollback;

-- The month: by the person's own days, whenever they are closed.
begin;
select pg_temp.check(private.grants_day(:quin, '2027-03-10', 5700, 6000) is false, 'no mode then, so no');
insert into public.streak_modes (user_id, mode, starts_on, locked_until) values (:quin, 'goal', '2027-01-01', now() + interval '1 month');
insert into public.study_days (user_id, day, starts_at, ends_at, status, completed_at, granted)
values (:quin, '2027-03-02', '2027-03-02', '2027-03-03', 'completed', '2027-03-03', true);
select pg_temp.check(not private.grants_day(:quin, '2027-03-31', 5700, 6000), 'no more than the month allows');
select pg_temp.check(private.grants_day(:quin, '2027-04-01', 5700, 6000), 'the next month starts afresh');
select pg_temp.check(private.grants_day(:quin, '2027-02-28', 5700, 6000), 'the month before has its own');
rollback;

begin;
update private.streak_grants set share = 0.5;
select pg_temp.check(not private.grants_day(:quin, '2027-03-10', 1799, 2400), 'never under 30 minutes');
insert into public.streak_modes (user_id, mode, starts_on, locked_until) values (:quin, 'goal', '2027-01-01', now() + interval '1 month');
select pg_temp.check(not private.grants_day(:quin, '2027-03-10', 1799, 2400) and private.grants_day(:quin, '2027-03-10', 1800, 2400), 'not with the mode either');
rollback;

begin;
set local role authenticated;
select pg_temp.as_user(:quin);
select pg_temp.fails($$select * from private.streak_grants$$, 'nobody can read the numbers');
select pg_temp.fails($$select private.grants_day('00000000-0000-0000-0000-000000000161', current_date, 1, 1)$$, 'or try them out');
select pg_temp.fails($$update study_days set granted = true$$, 'or grant themselves a day');
rollback;

\o
\echo 'granted streak checks passed'
