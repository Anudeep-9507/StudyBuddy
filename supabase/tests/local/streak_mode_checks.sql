-- Checks for the streak mode. Run by run.sh.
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

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000151', 'ola@example.com', '{"timezone":"UTC"}'),
  ('00000000-0000-0000-0000-000000000152', 'pau@example.com', '{"timezone":"UTC"}');
\set ola '''00000000-0000-0000-0000-000000000151'''
\set pau '''00000000-0000-0000-0000-000000000152'''

-- ------------------------------------------------------------------ setting it, and the month
begin;
set local role authenticated;
select pg_temp.as_user(:ola);
select pg_temp.check(my_streak() ->> 'mode' = 'minutes' and my_streak() ->> 'targetMinutes' = '30' and my_streak() ->> 'modeLockedUntil' is null,
                     'everyone starts with 30 minutes, not locked');
select pg_temp.check(set_streak_mode('minutes') ->> 'modeLockedUntil' is null, 'picking the mode already in use locks nothing');
select pg_temp.check(set_streak_mode('goal') ->> 'mode' = 'goal', 'the daily goal counts from today when nothing was studied');
select pg_temp.check(my_streak() ->> 'targetMinutes' = '120', 'today needs the daily goal');
select pg_temp.check((my_streak() ->> 'modeLockedUntil')::timestamptz = now() + interval '1 month', 'it is locked for a month');
select pg_temp.fails($$select set_streak_mode('minutes')$$, 'it can''t be changed within the month');
select pg_temp.check(set_streak_mode('goal') ->> 'mode' = 'goal' and (select count(*) = 1 from streak_modes), 'setting it again doesn''t start another month');
select pg_temp.fails($$select set_streak_mode('hours')$$, 'only the two modes');
select pg_temp.fails($$select set_streak_mode(null)$$, 'nothing is no mode');
select pg_temp.fails($$insert into streak_modes (user_id, mode, starts_on, locked_until) values (auth.uid(), 'minutes', current_date, now() + interval '1 day')$$, 'only through the function');
select pg_temp.fails($$update streak_modes set locked_until = now()$$, 'nobody opens their own lock');
select pg_temp.fails($$delete from streak_modes$$, 'nor deletes it');
select pg_temp.fails($$select private.sync_streak(auth.uid())$$, 'the inside stays inside');
select pg_temp.as_user(:pau);
select pg_temp.check((select count(*) = 0 from streak_modes), 'someone else''s mode can''t be seen');
rollback;

begin;
set local role anon;
select pg_temp.fails($$select set_streak_mode('goal')$$, 'signed out, there is no mode');
rollback;

begin;
select pg_temp.begin_streak(:ola, 40, 'goal');
select pg_temp.as_user(:ola);
select pg_temp.check(my_streak() ->> 'modeLockedUntil' is null, 'after the month it is open again');
select pg_temp.check(my_streak() ->> 'mode' = 'goal', 'and stays as it was');
select private.sync_streak(:ola, now() + interval '3 months');
select pg_temp.check(private.streak_target(:ola, ((now() + interval '3 months') at time zone 'UTC')::date) = 7200, 'for as long as nobody changes it');
select pg_temp.check(set_streak_mode('minutes') ->> 'mode' = 'minutes', 'it can be changed');
select pg_temp.fails($$select set_streak_mode('goal')$$, 'which starts a new month');
rollback;

-- The month is the person's own: 31 January at 2 in the morning in Kolkata is still 30 January in UTC.
select pg_temp.check((('2027-01-30 20:30+00'::timestamptz at time zone 'Asia/Kolkata' + interval '1 month') at time zone 'Asia/Kolkata') = '2027-02-27 20:30+00',
                     'a month from 31 January is 28 February where they are');

-- ------------------------------------------------------------------ set on a day with study: from tomorrow
begin;
select pg_temp.begin_streak(:ola, 0, null);
insert into public.study_spans (user_id, source, started_at, ended_at) values (:ola, 'room', pg_temp.midnight(0), pg_temp.midnight(0) + interval '10 seconds');
select pg_temp.as_user(:ola);
select pg_temp.check(set_streak_mode('goal') ->> 'mode' = 'minutes' and my_streak() ->> 'nextMode' = 'goal' and my_streak() ->> 'targetMinutes' = '30',
                     'a day that has begun keeps its mode, and the new one waits for tomorrow');
select pg_temp.fails($$select set_streak_mode('minutes')$$, 'it is locked before it starts too');
select private.sync_streak(:ola, pg_temp.midnight(-1) + interval '1 hour');
select pg_temp.check((select target_seconds = 7200 from public.study_days where user_id = :ola and day = (now() at time zone 'UTC')::date + 1), 'tomorrow needs the daily goal');
rollback;

-- ------------------------------------------------------------------ what a day needs
begin;
update public.profiles set daily_goal_minutes = 60 where id = :ola;
select pg_temp.begin_streak(:ola, 4, 'goal');
select pg_temp.study(:ola, 4, 60);
select pg_temp.study(:ola, 3, 59);
select pg_temp.study(:ola, 2, 60);
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 4)).status = 'completed', 'reaching the daily goal completes the day');
select pg_temp.check((pg_temp.day(:ola, 3)).status = 'frozen', 'a minute short of it is a missed day, and uses a freeze');
select pg_temp.check((pg_temp.day(:ola, 2)).streak = 2, 'the streak goes on after it');
rollback;

begin;
select pg_temp.begin_streak(:ola, 2, 'goal');
insert into public.daily_targets (user_id, day, goal_minutes) values (:ola, (now() at time zone 'UTC')::date - 2, 45);
select pg_temp.study(:ola, 2, 45);
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 2)).status is distinct from 'completed', 'a goal written for one day changes nothing');
rollback;

-- ------------------------------------------------------------------ changing the daily goal
begin;
select pg_temp.begin_streak(:ola, 2, 'goal');
select pg_temp.study(:ola, 2, 60);
update public.profiles set daily_goal_minutes = 30 where id = :ola;
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 2)).status <> 'completed' or (pg_temp.day(:ola, 2)).status is null, 'a lower goal doesn''t rescue a day that is over');
select pg_temp.check((pg_temp.day(:ola, 0)).target_seconds = 1800, 'today takes the new goal while nothing was studied');
update public.profiles set daily_goal_minutes = 120 where id = :ola;
select pg_temp.check((pg_temp.day(:ola, 0)).target_seconds = 7200, 'as often as it changes');
insert into public.study_spans (user_id, source, started_at, ended_at) values (:ola, 'focus', pg_temp.midnight(0), pg_temp.midnight(0) + interval '1 second');
update public.profiles set daily_goal_minutes = 30 where id = :ola;
select pg_temp.check((pg_temp.day(:ola, 0)).target_seconds = 7200, 'until today is started');
select pg_temp.study(:ola, 0, 40);
insert into public.daily_targets (user_id, day, goal_minutes) values (:ola, (now() at time zone 'UTC')::date, 30);
select private.sync_streak(:ola, pg_temp.midnight(0) + interval '20 hours');
select pg_temp.check((pg_temp.day(:ola, 0)).status = 'open', 'a lower goal can''t save the streak after that');
select private.sync_streak(:ola, pg_temp.midnight(-1) + interval '1 hour');
select pg_temp.check((pg_temp.day(:ola, 0)).status in ('missed', 'frozen') and (pg_temp.day(:ola, -1)).target_seconds = 1800, 'and tomorrow needs the new one');
rollback;

begin;
select pg_temp.begin_streak(:ola, 0, 'goal');
insert into public.study_spans (user_id, source, started_at, ended_at) values (:ola, 'focus', pg_temp.midnight(0), pg_temp.midnight(0) + interval '40 minutes');
update public.profiles set daily_goal_minutes = 30 where id = :ola;
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 0)).status = 'open' and (pg_temp.day(:ola, 0)).target_seconds = 7200, 'nor does a day that has begun follow it');
update public.profiles set daily_goal_minutes = 600 where id = :ola;
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 0)).target_seconds = 7200, 'a higher goal starts tomorrow too');
rollback;

-- Lowering the goal and changing the mode on the same day.
begin;
select pg_temp.begin_streak(:ola, 0, null);
update public.profiles set daily_goal_minutes = 45 where id = :ola;
select pg_temp.as_user(:ola);
select pg_temp.check(set_streak_mode('goal') ->> 'targetMinutes' = '45' and my_streak() ->> 'begun' = 'false', 'the daily goal takes the goal of that moment, never less than the 30 minutes before');
update public.profiles set daily_goal_minutes = 60 where id = :ola;
select pg_temp.check(my_streak() ->> 'targetMinutes' = '60', 'and still follows it while today isn''t started');
insert into public.study_sessions (user_id, started_at, technique, segments, roomed) values (:ola, now(), 'pomodoro', '[{"kind":"break","minutes":10}]', false);
select pg_temp.check(my_streak() ->> 'begun' = 'false', 'a break doesn''t start the day');
delete from public.study_sessions where user_id = :ola;
insert into public.study_sessions (user_id, started_at, technique, segments, roomed) values (:ola, now(), 'pomodoro', '[{"kind":"focus","minutes":25}]', false);
select pg_temp.check(my_streak() ->> 'begun' = 'true', 'the timer does, in a room or not');
update public.profiles set daily_goal_minutes = 30 where id = :ola;
select pg_temp.check(my_streak() ->> 'targetMinutes' = '60', 'and from then on a new goal waits');
rollback;

begin;
select pg_temp.begin_streak(:ola, 40, 'goal');
select pg_temp.as_user(:ola);
select private.sync_streak(:ola);
select pg_temp.check(my_streak() ->> 'targetMinutes' = '120' and set_streak_mode('minutes') ->> 'targetMinutes' = '30', 'back to 30 minutes counts from today when nothing was studied');
rollback;

begin;
select pg_temp.begin_streak(:ola, 0, null);
insert into public.study_spans (user_id, source, started_at, ended_at) values (:ola, 'focus', pg_temp.midnight(0), pg_temp.midnight(0) + interval '20 minutes');
update public.profiles set daily_goal_minutes = 300 where id = :ola;
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 0)).target_seconds = 1800, 'with 30 minutes as the mode the goal makes no difference');
rollback;

begin;
update public.profiles set daily_goal_minutes = 60 where id = :ola;
select pg_temp.begin_streak(:ola, 1, 'goal');
select pg_temp.study(:ola, 1, 60);
select private.sync_streak(:ola);
update public.profiles set daily_goal_minutes = 600 where id = :ola;
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 1)).status = 'completed' and (pg_temp.day(:ola, 1)).target_seconds = 3600, 'a higher goal doesn''t take a day away');
select private.rebuild_streak(:ola);
select pg_temp.check((select current_streak from public.user_streaks where user_id = :ola) is not null, 'the streak can still be rebuilt');
rollback;

-- ------------------------------------------------------------------ never under 30 minutes
select pg_temp.fails($$update public.profiles set daily_goal_minutes = 29 where id = '00000000-0000-0000-0000-000000000151'$$, 'a daily goal is at least 30 minutes');
select pg_temp.fails($$insert into public.daily_targets (user_id, day, goal_minutes) values ('00000000-0000-0000-0000-000000000151', current_date, 0)$$, 'so is one day''s');
begin;
-- Even if a lower goal found its way in.
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.profiles'::regclass and pg_get_constraintdef(oid) like '%daily_goal_minutes%' loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end $$;
update public.profiles set daily_goal_minutes = 5 where id = :ola;
select pg_temp.begin_streak(:ola, 1, 'goal');
select pg_temp.study(:ola, 1, 29);
select private.sync_streak(:ola);
select pg_temp.check((pg_temp.day(:ola, 1)).status is distinct from 'completed', 'the streak never takes less than 30 minutes');
rollback;

begin;
select pg_temp.begin_streak(:pau, 0, 'goal');
delete from public.profiles where id = :pau;
select pg_temp.check((select count(*) = 0 from public.streak_modes where user_id = :pau), 'the mode goes with the account');
rollback;

\o
\echo 'streak mode checks passed'
