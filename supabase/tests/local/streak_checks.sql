-- Checks for streaks and freezes. Run by run.sh.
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

-- Studies for some minutes from a local time, as the triggers would have recorded it.
create or replace function pg_temp.study(p_user uuid, p_at timestamp, p_minutes numeric, p_source text default 'focus') returns void
language sql as $$
  insert into public.study_spans (user_id, source, started_at, ended_at)
  select p.id, p_source, p_at at time zone p.timezone, (p_at at time zone p.timezone) + make_interval(secs => (p_minutes * 60)::float)
  from public.profiles p where p.id = p_user;
$$;
-- Brings the streak up to date as of a local time, and shows it as "streak/longest/freezes/progress".
create or replace function pg_temp.at(p_user uuid, p_at timestamp) returns text
language plpgsql as $$
begin
  perform private.sync_streak(p_user, p_at at time zone (select timezone from public.profiles where id = p_user));
  return (select concat_ws('/', current_streak, longest_streak, freezes, freeze_progress) from public.user_streaks where user_id = p_user);
end $$;
create or replace function pg_temp.days(p_user uuid) returns text
language sql as $$ select string_agg(left(status, 1), '' order by day) from public.study_days where user_id = p_user $$;

-- This scratch database still holds the sessions of the checks before this one.
truncate public.study_sessions, public.user_streaks, public.study_days cascade;

-- Common rooms that focus sessions of the checks before this opened.
truncate public.study_rooms cascade;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000131', 'ivy@example.com', '{"timezone":"Asia/Kolkata"}'),
  ('00000000-0000-0000-0000-000000000132', 'jon@example.com', '{"timezone":"America/New_York"}'),
  ('00000000-0000-0000-0000-000000000133', 'kai@example.com', '{"timezone":"UTC","display_name":"Kai"}'),
  ('00000000-0000-0000-0000-000000000134', 'lea@example.com', '{"timezone":"UTC","display_name":"Lea"}');
\set ivy '''00000000-0000-0000-0000-000000000131'''
\set jon '''00000000-0000-0000-0000-000000000132'''
\set kai '''00000000-0000-0000-0000-000000000133'''
\set lea '''00000000-0000-0000-0000-000000000134'''

-- ------------------------------------------------------------------ the example in the request
begin;
select pg_temp.check(pg_temp.at(:ivy, '2030-03-01 08:00') = '0/0/1/0', 'a new student has one freeze');
select pg_temp.study(:ivy, '2030-03-01 09:00', 15);
select pg_temp.study(:ivy, '2030-03-01 14:00', 10, 'room');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-01 15:00') = '0/0/1/0', '25 minutes are not enough');
select pg_temp.study(:ivy, '2030-03-01 20:00', 5);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-01 20:05') = '1/1/1/1', '15 + 10 + 5 minutes, alone and in a room, make the day');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-01 23:59') = '1/1/1/1', 'and count it once');
select pg_temp.study(:ivy, d + time '10:00', 30) from generate_series(timestamp '2030-03-02', '2030-03-04', '1 day') d;
select pg_temp.check(pg_temp.at(:ivy, '2030-03-04 22:00') = '4/4/1/4', 'days 1 to 4: one freeze');
select pg_temp.study(:ivy, '2030-03-05 10:00', 30);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-05 22:00') = '5/5/2/0', 'day 5 earns a freeze and the count starts over');
select pg_temp.check((select freeze_earned from study_days where day = '2030-03-05'), 'and the day remembers it');
select pg_temp.study(:ivy, d + time '10:00', 30) from generate_series(timestamp '2030-03-06', '2030-03-07', '1 day') d;
select pg_temp.check(pg_temp.at(:ivy, '2030-03-07 22:00') = '7/7/2/2', 'days 6 and 7');
select pg_temp.study(:ivy, '2030-03-08 10:00', 29);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-08 23:59') = '7/7/2/2', 'day 8 is not missed until it is over');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-09 00:00') = '7/7/1/0', 'then a freeze keeps the streak, which does not grow, and the count towards a freeze is lost');
select pg_temp.study(:ivy, '2030-03-09 10:00', 30);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-09 22:00') = '8/8/1/1', 'day 9');
select pg_temp.check(pg_temp.days(:ivy) = 'cccccccfc', 'the history says so');
-- One freeze left: the first missed day uses it, the second ends the streak, the third has nothing to lose.
select pg_temp.check(pg_temp.at(:ivy, '2030-03-11 12:00') = '8/8/0/0', 'a second freeze');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-13 12:00') = '0/8/0/0', 'none left: the streak ends, the longest stays');
select pg_temp.check(pg_temp.days(:ivy) = 'cccccccfcfmo', 'days with nothing to say are not kept');
rollback;

-- ------------------------------------------------------------------ freezes stop at three
begin;
select pg_temp.study(:ivy, d + time '10:00', 30) from generate_series(timestamp '2030-03-01', '2030-03-20', '1 day') d;
insert into user_streaks (user_id, day) values (:ivy, '2030-03-01');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-09 22:00') = '9/9/2/4', 'nine days, worked out in one go');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-10 22:00') = '10/10/3/0', 'ten days: three freezes');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-20 22:00') = '20/20/3/0', 'twenty days: still three');
select pg_temp.check((select count(*) = 2 from study_days where freeze_earned), 'and only two were earned');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-24 00:00') = '20/20/0/0', 'three missed days use all three');
select pg_temp.check(pg_temp.at(:ivy, '2030-03-24 23:59') = '20/20/0/0', 'the fourth is not over yet');
select pg_temp.study(:ivy, '2030-03-24 23:29', 30.9);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-25 09:00') = '21/21/0/1', 'and is saved in its last half hour');
rollback;

-- ------------------------------------------------------------------ adding study up
begin;
select pg_temp.study(:ivy, '2030-03-01 10:00', 20);
select pg_temp.study(:ivy, '2030-03-01 10:05', 20, 'room');
select pg_temp.at(:ivy, '2030-03-01 12:00');
select pg_temp.check((select study_seconds = 1500 and status = 'open' from study_days), 'focus inside a room counts once: 25 minutes');
rollback;
begin;
insert into user_streaks (user_id, day) values (:ivy, '2030-03-01');
select pg_temp.study(:ivy, '2030-03-01 23:30', 70);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-02 01:00') = '2/2/1/2', 'a session across midnight can make both days');
select pg_temp.check((select array_agg(study_seconds order by day) = '{1800,2400}' from study_days), 'each with its own minutes');
rollback;
begin;
insert into user_streaks (user_id, day) values (:ivy, '2030-03-01');
select pg_temp.study(:ivy, '2030-03-01 23:45', 30);
select pg_temp.check(pg_temp.at(:ivy, '2030-03-02 01:00') = '0/0/1/0', '15 minutes on each side make neither');
rollback;
begin;
select pg_temp.check(pg_temp.at(:ivy, '2030-03-01 12:00') = '0/0/1/0' and pg_temp.at(:ivy, '2030-06-01 12:00') = '0/0/1/0', 'without a streak a missed day uses no freeze');
select pg_temp.check((select count(*) = 1 from study_days), 'and leaves no rows');
rollback;

-- ------------------------------------------------------------------ time zones
begin; -- New York springs forward on 10 March 2030 (23 hours) and falls back on 3 November (25 hours).
insert into user_streaks (user_id, day) values (:jon, '2030-03-09');
select pg_temp.study(:jon, d + time '23:30', 30) from generate_series(timestamp '2030-03-09', '2030-03-12', '1 day') d;
select pg_temp.check(pg_temp.at(:jon, '2030-03-13 00:00') = '4/4/1/4', 'the last half hour of each day counts across a clock change');
select pg_temp.check((select ends_at - starts_at = '23 hours' from study_days where day = '2030-03-10'), 'the short day has 23 hours');
rollback;
begin;
insert into user_streaks (user_id, day) values (:jon, '2030-11-02');
select pg_temp.study(:jon, d + time '00:00', 30) from generate_series(timestamp '2030-11-02', '2030-11-04', '1 day') d;
select pg_temp.check(pg_temp.at(:jon, '2030-11-04 08:00') = '3/3/1/3', 'and in autumn');
select pg_temp.check((select ends_at - starts_at = '25 hours' from study_days where day = '2030-11-03'), 'the long day has 25 hours');
rollback;
begin; -- Moving, today. Days can't be counted twice or fall in a gap.
select private.sync_streak(:jon);
create temp table before as select * from study_days where user_id = :jon;
update profiles set timezone = 'Pacific/Honolulu' where id = :jon;
select pg_temp.check((select count(*) = 1 and bool_and(d.ends_at = b.ends_at + ((b.day + 1)::timestamp at time zone 'Pacific/Honolulu' - b.ends_at)) from study_days d join before b using (user_id, day)),
  'going west makes the current day longer');
update profiles set timezone = 'Pacific/Kiritimati' where id = :jon;
select private.sync_streak(:jon);
select pg_temp.check((select (now() at time zone 'Pacific/Kiritimati')::date - day in (0) from user_streaks where user_id = :jon), 'going far east moves to the day it is there');
select pg_temp.check((select bool_and(ends_at >= starts_at) from study_days where user_id = :jon) and (select ends_at > now() from study_days join user_streaks using (user_id, day) where user_id = :jon), 'the new day is open');
update profiles set timezone = 'America/New_York' where id = :jon;
select private.sync_streak(:jon);
select pg_temp.check((select count(*) = 1 and bool_and(ends_at > now()) from study_days where user_id = :jon and ends_at > now()), 'and coming back leaves one open day');
select pg_temp.fails($$update profiles set timezone = 'Mars/Base' where id = '00000000-0000-0000-0000-000000000132'$$, 'an unknown zone is refused');
rollback;

-- ------------------------------------------------------------------ focus mode, as the app writes it
-- Time passes by moving everything back. The seeded times skip the triggers.
create or replace function pg_temp.pass(p interval) returns void
language plpgsql as $$
begin
  set local session_replication_role = replica;
  update public.study_sessions set started_at = started_at - p, run_started_at = run_started_at - p, paused_at = paused_at - p, ended_at = ended_at - p;
  update public.study_spans set started_at = started_at - p, ended_at = ended_at - p;
  update public.study_rooms set timer_started_at = timer_started_at - p, timer_paused_at = timer_paused_at - p;
  update public.study_room_members set last_seen_at = last_seen_at - p, counted_until = counted_until - p, joined_at = joined_at - p, left_at = left_at - p;
  set local session_replication_role = origin;
end $$;
create or replace function pg_temp.mins(p_user uuid) returns numeric
language sql as $$
  select coalesce(round(sum(extract(epoch from upper(x) - lower(x))) / 60, 1), 0) from unnest(private.studied(p_user, now() - interval '3 days', now())) x $$;

begin;
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"focus","minutes":40}]', current_date);
select pg_temp.pass('10 min');
select pg_temp.check(pg_temp.mins(:kai) = 10, 'a running timer counts as it goes');
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":5}]';
select pg_temp.pass('20 min');
select pg_temp.check(pg_temp.mins(:kai) = 10, 'a break does not count');
update study_sessions set paused_at = null, paused_ms = 20 * 60000;
select pg_temp.pass('5 min');
update study_sessions set ended_at = now(), focus_seconds = 900;
select pg_temp.check(pg_temp.mins(:kai) = 15 and (select count(*) = 2 from study_spans), 'the run after it does');
select pg_temp.pass('60 min');
select pg_temp.check(pg_temp.mins(:kai) = 15, 'an ended session stays as it was');
-- Left running after the slot ran out (the laptop was closed): only the slot counts.
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"focus","minutes":25}]', current_date);
select pg_temp.pass('9 hours');
select pg_temp.check(pg_temp.mins(:kai) = 40, 'an abandoned timer counts to the end of its slot');
update study_sessions set ended_at = now(), focus_seconds = 1500 where ended_at is null;
select pg_temp.check(pg_temp.mins(:kai) = 40, 'and the same once it is finished');
rollback;

begin;
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"focus","minutes":30}]', current_date);
select pg_temp.pass('1797 seconds');
update study_sessions set ended_at = now(), focus_seconds = 1800;
select pg_temp.check(pg_temp.mins(:kai) = 30, 'a slot that ran out a moment early on the other clock counts in full');
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"focus","minutes":30}]', current_date);
select pg_temp.pass('12 min');
update study_sessions set paused_ms = 12 * 60000 where ended_at is null;
select pg_temp.check(pg_temp.mins(:kai) = 30, 'a restarted timer gives its time back');
select pg_temp.pass('3 min');
update study_sessions set ended_at = now(), focus_seconds = 180 where ended_at is null;
select pg_temp.check(pg_temp.mins(:kai) = 33, 'and counts from there');
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"break","minutes":15}]', current_date);
select pg_temp.pass('15 min');
update study_sessions set ended_at = now() where ended_at is null;
select pg_temp.check(pg_temp.mins(:kai) = 33, 'a break slot counts nothing');
rollback;

-- A day that was completed stays completed when the timer that did it is restarted.
begin;
select private.sync_streak(:kai);
update study_days set starts_at = now() - interval '2 hours', ends_at = now() + interval '2 hours';
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"focus","minutes":60}]', current_date);
select pg_temp.pass('31 min');
update study_sessions set paused_ms = 31 * 60000;
select pg_temp.check((select status = 'completed' and study_seconds = 1860 from study_days) and (select current_streak = 1 from user_streaks), 'restarting past 30 minutes keeps the day');
select private.sync_streak(:kai);
select pg_temp.check((select current_streak = 1 and freeze_progress = 1 from user_streaks), 'and running it again adds nothing');
rollback;

-- What a student can't do.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000133';
insert into study_sessions (segments, technique, started_at, ended_at, focus_seconds, local_date) values
  ('[{"kind":"focus","minutes":600}]', 'custom', now() - interval '10 hours', now(), 36000, current_date);
insert into study_sessions (segments, technique, started_at, local_date, run_started_at) values
  ('[{"kind":"focus","minutes":600}]', 'custom', now() - interval '9 hours', current_date, now() - interval '9 hours');
update study_sessions set run_started_at = now() - interval '9 hours', started_at = now() - interval '9 hours 1 minute' where ended_at is null;
select pg_temp.check((select my_streak() ->> 'todaySeconds' = '0'), 'made-up sessions count nothing');
select pg_temp.check((select (my_streak() ->> 'counting')::boolean), 'only the time from now on');
select pg_temp.fails($$insert into study_spans (user_id, source, started_at, ended_at) values (auth.uid(), 'focus', now() - interval '1 hour', now())$$, 'spans are not theirs to write');
select pg_temp.fails($$update user_streaks set freezes = 3$$, 'nor freezes');
select pg_temp.fails($$update study_days set status = 'completed', completed_at = now()$$, 'nor days');
select pg_temp.fails($$select private.sync_streak(auth.uid(), now() + interval '1 year')$$, 'nor the clock');
select pg_temp.check((select count(*) = 1 from user_streaks), 'they read their own');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000134';
select pg_temp.check(not exists (select 1 from user_streaks) and not exists (select 1 from study_days) and not exists (select 1 from study_spans), 'and nobody else''s');
set local role anon;
select pg_temp.fails($$select my_streak()$$, 'signed out, there is no streak');
rollback;

-- ------------------------------------------------------------------ study rooms
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000133';
select create_study_room('Hall', 'public', 8, 25, 5);
create temp table hall as select id from study_rooms;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000134';
select join_study_room((select id from hall));
reset role;
grant select on hall to authenticated;
-- Both keep an open tab for some minutes: the seat is renewed every two.
create or replace function pg_temp.sit(p_minutes integer) returns void
language plpgsql as $$
begin
  for i in 1 .. p_minutes / 2 loop
    perform pg_temp.pass('2 min');
    update public.study_room_members set last_seen_at = now() where left_at is null;
  end loop;
end $$;
select pg_temp.sit(10);
select pg_temp.check(pg_temp.mins(:lea) = 0, 'sitting in a room before the timer starts counts nothing');
select set_config('request.jwt.claim.sub', :kai, true), control_room_timer(id, 'start') from hall;
select pg_temp.sit(20);
select pg_temp.check(pg_temp.mins(:kai) = 20 and pg_temp.mins(:lea) = 20, 'the room''s focus counts for everyone in it');
select pg_temp.check((select count(*) = 2 from study_spans), 'as one span each');
select pg_temp.sit(10);
select pg_temp.check(pg_temp.mins(:lea) = 25, 'its break does not');
select pg_temp.sit(4);
select pg_temp.check(pg_temp.mins(:lea) = 29, 'the next round does');
select set_config('request.jwt.claim.sub', :kai, true), control_room_timer(id, 'pause') from hall;
select pg_temp.sit(6);
select set_config('request.jwt.claim.sub', :kai, true), control_room_timer(id, 'resume') from hall;
select pg_temp.check(pg_temp.mins(:lea) = 29, 'a paused room does not');
-- Lea steps away for a while; Kai keeps going.
select set_config('request.jwt.claim.sub', :lea, true), keep_study_seat(id, false, 'away') from hall;
select pg_temp.sit(4);
select set_config('request.jwt.claim.sub', :lea, true), keep_study_seat(id, false, 'auto') from hall;
select pg_temp.sit(2);
select pg_temp.check(pg_temp.mins(:lea) = 31 and pg_temp.mins(:kai) = 35, 'being away or on a break of your own does not');
select set_config('request.jwt.claim.sub', :lea, true), keep_study_seat(id) from hall;
select pg_temp.check((select desk_status = 'auto' from study_room_members where user_id = :lea), 'renewing leaves the status alone');
-- Focus mode at the same time, with a break in it.
insert into study_sessions (user_id, technique, segments, local_date) values (:kai, 'custom', '[{"kind":"focus","minutes":50}]', current_date);
select pg_temp.sit(4);
select pg_temp.check(pg_temp.mins(:kai) = 39, 'focus mode in a room counts once');
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":4}]';
select pg_temp.sit(4);
select pg_temp.check(pg_temp.mins(:kai) = 39 and pg_temp.mins(:lea) = 39, 'a break from it is a break in the room, too');
update study_sessions set paused_at = null, paused_ms = 4 * 60000;
select pg_temp.sit(2);
select pg_temp.check(pg_temp.mins(:kai) = 41, 'and then it goes on');
update study_sessions set ended_at = now(), focus_seconds = 360;
-- Lea's connection drops.
do $$ begin
  for i in 1 .. 10 loop
    perform pg_temp.pass('2 min');
    update public.study_room_members set last_seen_at = now() where user_id = '00000000-0000-0000-0000-000000000133';
  end loop;
end $$;
select set_config('request.jwt.claim.sub', :lea, true), join_study_room(id) from hall;
select pg_temp.check(pg_temp.mins(:lea) = 46, 'time offline counts to the end of that round, no further');
-- Leaving, and closing.
select pg_temp.check((select timer_started_at is not null from study_rooms), 'the timer kept going for Lea');
select set_config('request.jwt.claim.sub', :kai, true), control_room_timer(id, 'reset'), control_room_timer(id, 'start') from hall;
create temp table was as select pg_temp.mins(:kai) as kai, pg_temp.mins(:lea) as lea;
select pg_temp.pass('1 min');
select set_config('request.jwt.claim.sub', :lea, true), leave_study_room();
select pg_temp.pass('1 min');
select pg_temp.check((select pg_temp.mins(:lea) = lea + 1 from was), 'leaving counts up to then');
select set_config('request.jwt.claim.sub', :kai, true), close_study_room(id) from hall;
select pg_temp.check((select pg_temp.mins(:kai) = kai + 2 from was), 'and so does closing the room');
rollback;

-- Deleting an account while its room runs works, and its room mates keep their time.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000133';
select control_room_timer(create_study_room('Hall', 'public', 8, 25, 5), 'start');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000134';
select join_study_room((select id from study_rooms));
reset role;
select private.sync_streak(:kai);
select pg_temp.pass('2 min');
delete from auth.users where id = :kai;
select pg_temp.check(pg_temp.mins(:lea) = 2 and not exists (select 1 from user_streaks where user_id = :kai), 'deleting an account');
rollback;

-- ------------------------------------------------------------------ past sessions
begin;
set local session_replication_role = replica;
insert into study_sessions (user_id, technique, segments, started_at, ended_at, focus_seconds, local_date)
select :kai, 'custom', '[]', now() - make_interval(days => d), now() - make_interval(days => d) + interval '40 min', case when d = 3 then 600 else 2400 end, current_date - d
from generate_series(1, 9) d where d <> 6;
set local session_replication_role = origin;
select private.rebuild_streak(:kai);
select private.rebuild_streak(:kai);
select pg_temp.check((select count(*) = 8 from study_spans), 'past sessions are recorded once');
-- Oldest first: 3 days, day 6 frozen, 2 days, day 3 has 10 minutes and no freeze is left, 2 days.
select pg_temp.check((select current_streak = 2 and longest_streak = 5 and freezes = 0 and freeze_progress = 2 from user_streaks), 'and the streak is worked out by the new rules');
rollback;
\o
\echo 'streak checks passed'
