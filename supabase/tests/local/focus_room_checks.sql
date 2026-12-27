-- Checks for focusing in a study room. Run by run.sh.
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

-- Time passes by moving everything back, without the triggers.
create or replace function pg_temp.pass(p interval) returns void
language plpgsql security definer as $$
begin
  set local session_replication_role = replica;
  update public.study_sessions set started_at = started_at - p, run_started_at = run_started_at - p, paused_at = paused_at - p, ended_at = ended_at - p;
  update public.study_spans set started_at = started_at - p, ended_at = ended_at - p;
  update public.study_rooms set timer_started_at = timer_started_at - p, timer_paused_at = timer_paused_at - p, created_at = created_at - p;
  update public.study_room_members set last_seen_at = last_seen_at - p, counted_until = counted_until - p, joined_at = joined_at - p, left_at = left_at - p, exiting_at = exiting_at - p;
  set local session_replication_role = origin;
end $$;
create or replace function pg_temp.act(p_user text) returns void
language sql as $$ select set_config('request.jwt.claim.sub', p_user, true) $$;
create or replace function pg_temp.mins(p_user text) returns numeric
language sql security definer as $$
  select coalesce(round(sum(extract(epoch from upper(x) - lower(x))) / 60, 1), 0) from unnest(private.studied(p_user::uuid, now() - interval '3 days', now())) x $$;
-- With what the seat they have now adds.
create or replace function pg_temp.live(p_user text) returns numeric
language sql security definer as $$
  select coalesce(round(sum(extract(epoch from upper(x) - lower(x))) / 60, 1), 0) from unnest(private.studied_now(p_user::uuid, now() - interval '3 days')) x $$;
create or replace function pg_temp.focus(p_minutes integer) returns void
language sql as $$ insert into public.study_sessions (technique, segments, local_date)
  values ('custom', jsonb_build_array(jsonb_build_object('kind', 'focus', 'minutes', p_minutes)), current_date) $$;
create or replace function pg_temp.stop() returns void
language sql as $$ update public.study_sessions set ended_at = now(), focus_seconds = 60 where user_id = auth.uid() and ended_at is null $$;
create or replace function pg_temp.room() returns text
language sql as $$ select public.my_study_room() ->> 'name' $$;

\set mia '''00000000-0000-0000-0000-000000000171'''
\set noa '''00000000-0000-0000-0000-000000000172'''
\set oli '''00000000-0000-0000-0000-000000000173'''
-- Common rooms that focus sessions of the checks before this opened.
truncate public.study_rooms cascade;
insert into auth.users (id, email, raw_user_meta_data) values
  (:mia, 'mia@example.com', '{"display_name":"Mia Park"}'),
  (:noa, 'noa@example.com', '{"display_name":"Noa"}'),
  (:oli, 'oli@example.com', '{"display_name":"Oli"}');

-- ------------------------------------------------------------------ a seat by itself
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'starting to focus opens the common room when there is no room');
select pg_temp.check((select my_study_room() ->> 'ownerId' is null and my_study_room() ->> 'privacy' = 'public'), 'which is public and has no host');
select pg_temp.check((select my_study_room() #>> '{members,0,own,phase}' = 'focus'), 'and shows that they focus');
select pg_temp.act(:noa);
select pg_temp.focus(60);
select pg_temp.check((select jsonb_array_length(my_study_room() -> 'members') = 2) and (select count(*) = 1 from study_rooms), 'the next person sits in the same one');
select pg_temp.check((select (x ->> 'hall')::boolean and not (x ->> 'mine')::boolean and x ->> 'count' = '2' from (select list_study_rooms() #> '{rooms,0}' x) l), 'it is in the directory');
select pg_temp.fails($$select control_room_timer((select id from study_rooms), 'start')$$, 'nobody can start a timer for everyone in a hall');
select pg_temp.fails($$select close_study_room((select id from study_rooms))$$, 'nor close it');
select pg_temp.fails($$select update_study_room((select id from study_rooms), 'Mine', 'private', 8, 25, 5)$$, 'nor change it');
select pg_temp.check((select i ->> 'host' is null and i ->> 'name' = 'The Common Room' from study_room_invite(my_study_room() ->> 'inviteCode') i), 'friends can be invited to it');
rollback;

-- What strangers and friends see in a hall.
begin;
set local role authenticated;
select pg_temp.act(:noa);
insert into subjects (id, name) values ('00000000-0000-0000-0000-0000000001f1', 'Chemistry');
insert into study_sessions (subject_id, technique, segments, local_date) values ('00000000-0000-0000-0000-0000000001f1', 'custom', '[{"kind":"focus","minutes":30}]', current_date);
select update_desk_note((select id from study_rooms), null, 'my note');
select pg_temp.check((select my_study_room() #>> '{members,0,subject}' = 'Chemistry'), 'someone sees their own subject');
select pg_temp.act(:mia);
select pg_temp.focus(30);
select pg_temp.check((select bool_and(m ->> 'subject' is null and m ->> 'note' is null) from jsonb_array_elements(my_study_room() -> 'members') m), 'a stranger does not see what they study');
insert into friendships (addressee_id) values (:noa);
select pg_temp.act(:noa);
update friendships set status = 'accepted';
select pg_temp.act(:mia);
select pg_temp.check((select bool_or(m ->> 'subject' = 'Chemistry' and m ->> 'note' = 'my note') from jsonb_array_elements(my_study_room() -> 'members') m), 'a friend does');
select pg_temp.act(:noa);
select pg_temp.stop();
select pg_temp.act(:mia);
select pg_temp.check((select list_study_mates() #>> '{0,state}' = 'away' and (list_study_mates() #>> '{0,inRoom}')::boolean), 'a friend who stopped is not called studying');
select pg_temp.check((select count(*) = 1 from jsonb_array_elements(my_study_room() -> 'members') m where m -> 'own' = 'null'), 'nor in the room');
rollback;

-- A private room goes first only for whoever sits there.
begin;
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 2, 25, 5);
select pg_temp.focus(60);
select pg_temp.check(pg_temp.room() = 'Den', 'whoever sits in their private room stays there when they start to focus');
select pg_temp.pass('10 min');
select pg_temp.stop();
select pg_temp.pass('1 min');
select leave_study_room();
select pg_temp.pass('1 min');
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'after leaving it they are seated in the common room, like anyone');
select pg_temp.check((select list_study_rooms() #>> '{rooms,0,name}' = 'The Common Room' and list_study_rooms() #>> '{rooms,1,name}' = 'Den'), 'which comes before their empty private room in the list');
select pg_temp.pass('1 min');
select join_study_room((select id from study_rooms where name = 'Den'));
select pg_temp.pass('10 min');
select pg_temp.check(pg_temp.room() = 'Den' and pg_temp.mins(:mia) = 21, 'joining the private room again keeps counting');
-- A lost connection is not leaving.
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":20}]' where ended_at is null;
select pg_temp.pass('26 min');
select pg_temp.check(my_study_room() is null, 'their seat runs out in a long break');
update study_sessions set paused_at = null, paused_ms = 26 * 60000 where ended_at is null;
select pg_temp.check(pg_temp.room() = 'The Common Room', 'and going on puts them in the common room, not back in the private one');
-- A friend who has sat there isn't put there either.
insert into friendships (addressee_id) values (:noa);
reset role;
update friendships set status = 'accepted';
insert into study_room_members (room_id, user_id, joined_at, last_seen_at, left_at)
  select id, :noa, now() - interval '2 days', now() - interval '2 days', now() - interval '1 day' from study_rooms where name = 'Den';
set local role authenticated;
select pg_temp.act(:noa);
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'nor is a friend put in a private room by their timer');
rollback;

-- From a private room, the public ones are still in sight.
begin;
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 2, 25, 5);
select pg_temp.act(:noa);
select pg_temp.focus(60);
select pg_temp.act(:oli);
select join_study_room((select id from study_rooms where name = 'The Common Room'));
create function pg_temp.faces() returns jsonb language sql as $$
  select x -> 'faces' from jsonb_array_elements(list_study_rooms() -> 'rooms') x where (x ->> 'hall')::boolean $$;
select pg_temp.act(:mia);
select pg_temp.check((select pg_temp.faces() #>> '{0,name}' = 'Noa' and pg_temp.faces() #>> '{0,own,phase}' = 'focus' and pg_temp.faces() #> '{0,own}' ? 'since'), 'the list says who focuses, first');
select pg_temp.check((select pg_temp.faces() #>> '{1,name}' = 'Oli' and pg_temp.faces() #> '{1,own}' = 'null'), 'and who is just there');
reset role;
insert into room_privacy (user_id, see_time, see_name) values (:noa, 'friends', 'friends') on conflict (user_id) do update set see_time = 'friends', see_name = 'friends';
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.check((select pg_temp.faces() #>> '{0,name}' = 'Someone' and not pg_temp.faces() #> '{0,own}' ? 'since' and pg_temp.faces() #>> '{0,own,phase}' = 'focus'), 'without the name and the time of someone who hides them');
rollback;

-- Halls fill up.
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
reset role;
update study_rooms set capacity = 2;
set local role authenticated;
select pg_temp.act(:noa);
select pg_temp.focus(60);
select pg_temp.act(:oli);
select pg_temp.focus(60);
select pg_temp.check(pg_temp.room() = 'The Common Room 2', 'another hall opens when the first is full');
rollback;

-- ------------------------------------------------------------------ leaving
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.pass('10 min');
select leave_study_room();
select pg_temp.check(pg_temp.room() = 'The Common Room', 'nobody leaves a public room while they focus');
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.pass('10 min');
select leave_study_room();
select pg_temp.check(pg_temp.room() = 'The Common Room', 'leaving a private room moves them to a public one');
select pg_temp.pass('10 min');
select pg_temp.check(pg_temp.mins(:mia) = 30 and (select (my_streak() ->> 'counting')::boolean), 'without losing a minute');
select join_study_room((select id from study_rooms where name = 'Den'));
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":5}]';
select leave_study_room();
select pg_temp.check(pg_temp.room() = 'The Common Room', 'in a break, too');
select join_study_room((select id from study_rooms where name = 'Den'));
select pg_temp.pass('6 min');
select leave_study_room();
select pg_temp.check(my_study_room() is null, 'a timer paused for too long holds nobody');
update study_sessions set paused_at = null, paused_ms = 6 * 60000;
select pg_temp.check(my_study_room() is not null and (select (my_streak() ->> 'counting')::boolean), 'and going on seats them and counts again');
select pg_temp.stop();
select leave_study_room();
select pg_temp.check(my_study_room() is null, 'without a timer, leaving is leaving');
rollback;

-- ------------------------------------------------------------------ what counts, for someone who turned the seat off
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(120);
update profiles set auto_room = false where id = :mia;
select pg_temp.pass('10 min');
select leave_study_room();
select pg_temp.check((select (s ->> 'outside')::boolean and not (s ->> 'counting')::boolean and s ->> 'todaySeconds' is not null from (select my_streak() s) x), 'leaving is noticed');
select pg_temp.pass('40 min');
select pg_temp.check(pg_temp.mins(:mia) = 10, 'time after leaving does not count, the time before does');
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":5}]';
select pg_temp.pass('5 min');
update study_sessions set paused_at = null, paused_ms = 5 * 60000;
select pg_temp.check(my_study_room() is null, 'a break later they are still out, as they chose');
update study_sessions set roomed = true;
select pg_temp.pass('5 min');
select pg_temp.check(pg_temp.mins(:mia) = 10, 'they can''t say they are in one');
select join_any_study_room();
select pg_temp.check(pg_temp.room() = 'The Common Room' and (select not (my_streak() ->> 'outside')::boolean and (my_streak() ->> 'counting')::boolean), 'one tap brings them back');
select pg_temp.pass('15 min');
select pg_temp.check(pg_temp.mins(:mia) = 25, 'and it counts from there');
select leave_study_room();
select pg_temp.pass('5 min');
select create_study_room('New', 'private', 4, 25, 5);
select pg_temp.pass('5 min');
select pg_temp.check(pg_temp.mins(:mia) = 30, 'a room of their own counts, too');
select leave_study_room();
select pg_temp.stop();
update profiles set auto_room = true where id = :mia;
select pg_temp.focus(30);
select pg_temp.check(my_study_room() is not null, 'with the setting back on, the next timer seats them again');
rollback;

-- A session that never counted isn't found again when the streak is rebuilt.
begin;
set local role authenticated;
select pg_temp.act(:mia);
update profiles set auto_room = false where id = :mia;
select pg_temp.focus(30);
select pg_temp.check(my_study_room() is null and (select (s ->> 'outside')::boolean and not (s ->> 'autoRoom')::boolean from (select my_streak() s) x), 'with the setting off, nobody is seated');
select pg_temp.pass('30 min');
update study_sessions set ended_at = now(), focus_seconds = 1800;
select pg_temp.check(pg_temp.mins(:mia) = 0, 'and nothing counts');
reset role;
select private.rebuild_streak(:mia);
select pg_temp.check(pg_temp.mins(:mia) = 0, 'not later either');
set local role authenticated;
select create_study_room('New', 'private', 4, 25, 5);
select pg_temp.focus(30);
select pg_temp.pass('10 min');
select pg_temp.check(pg_temp.mins(:mia) = 10, 'unless they sit in a room when they start');
rollback;

begin; -- Restarting outside a room.
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.pass('10 min');
update profiles set auto_room = false where id = :mia;
select leave_study_room();
select pg_temp.pass('5 min');
update study_sessions set paused_ms = 15 * 60000;
select pg_temp.check(pg_temp.mins(:mia) = 0, 'restarting gives the time back outside a room, too');
select pg_temp.pass('5 min');
select pg_temp.check(pg_temp.mins(:mia) = 0, 'and stays uncounted');
rollback;

begin; -- A break slot is no reason for a seat, or for a warning.
set local role authenticated;
select pg_temp.act(:mia);
update profiles set auto_room = false where id = :mia;
insert into study_sessions (technique, segments, local_date) values ('custom', '[{"kind":"break","minutes":15}]', current_date);
select pg_temp.check(my_study_room() is null and (select not (my_streak() ->> 'outside')::boolean), 'a break slot seats nobody and warns nobody');
rollback;

-- ------------------------------------------------------------------ nothing lost by accident
begin; -- The phone is locked for the whole slot.
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.pass('40 min');
select pg_temp.act(:noa);
select pg_temp.focus(10);
select pg_temp.stop();
select leave_study_room();
select pg_temp.check((select list_study_rooms() #>> '{rooms,0,count}' = '1'), 'a seat stays while its timer runs, whoever tidies up');
select pg_temp.act(:mia);
select pg_temp.check(keep_study_seat((select id from study_rooms)) = 'kept' and pg_temp.mins(:mia) = 40, 'and it counted');
select pg_temp.pass('40 min');
select pg_temp.check(my_study_room() is null and pg_temp.mins(:mia) = 60, 'the seat is free some minutes after the slot is over');
rollback;

begin; -- Offline in a break: the seat runs out, and they go on in the common room.
set local role authenticated;
select pg_temp.act(:noa);
select create_study_room('Club', 'public', 8, 25, 5);
select pg_temp.act(:mia);
select join_study_room((select id from study_rooms));
select pg_temp.focus(60);
select pg_temp.pass('10 min');
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":20}]';
select pg_temp.pass('26 min');
select pg_temp.check(my_study_room() is null, 'a seat still runs out in a long break');
update study_sessions set paused_at = null, paused_ms = 26 * 60000;
select pg_temp.check(pg_temp.room() = 'The Common Room', 'going on seats them in the common room');
select join_study_room((select id from study_rooms where name = 'Club'));
select pg_temp.pass('10 min');
select pg_temp.check(pg_temp.mins(:mia) = 20, 'and counts');
-- The host closes it, with Mia in the middle of a slot.
select pg_temp.act(:noa);
select close_study_room((select id from study_rooms where name = 'Club'));
select pg_temp.act(:mia);
select pg_temp.pass('5 min');
select pg_temp.check(pg_temp.room() = 'The Common Room' and pg_temp.mins(:mia) = 25, 'a room that closes moves them to another without losing a minute');
rollback;

begin; -- The host deletes their account.
set local role authenticated;
select pg_temp.act(:noa);
select create_study_room('Club', 'public', 8, 25, 5);
select pg_temp.focus(30);
select pg_temp.act(:mia);
select join_study_room((select id from study_rooms));
select pg_temp.focus(60);
reset role;
delete from auth.users where id = :noa;
set local role authenticated;
select pg_temp.check(pg_temp.room() = 'The Common Room' and (select not (my_streak() ->> 'outside')::boolean), 'nor does a host who deletes their account');
rollback;

begin; -- A seat from yesterday.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select leave_study_room();
select pg_temp.pass('1 hour');
select pg_temp.focus(10);
select join_study_room((select id from study_rooms where name = 'Den'));
select pg_temp.stop();
select pg_temp.act(:noa);
select create_study_room('Club', 'public', 8, 25, 5);
select pg_temp.act(:mia);
select join_study_room((select id from study_rooms where name = 'Club'));
select pg_temp.check(pg_temp.room() = 'Club' and not exists (select 1 from study_sessions where ended_at is null), 'a public room is open without a timer');
select pg_temp.pass('14 hours');
select pg_temp.focus(10);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'a new day starts in the common room, whatever rooms they sat in before');
rollback;

-- ------------------------------------------------------------------ on the way out
begin; -- Closing StudyBuddy without a timer.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select exit_study_room();
select pg_temp.pass('20 sec');
select pg_temp.check(pg_temp.room() = 'Den', 'a reload finds the seat');
select pg_temp.check(keep_study_seat((select id from study_rooms)) = 'kept', 'and keeps it');
select pg_temp.pass('2 min');
select pg_temp.check(pg_temp.room() = 'Den', 'for good');
select exit_study_room();
select pg_temp.pass('4 min');
select pg_temp.check(pg_temp.room() = 'Den', '4 minutes after closing the seat is still theirs');
select pg_temp.pass('61 sec');
select pg_temp.check(my_study_room() is null, '5 minutes after closing they are out of the room');
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'and the next timer starts in the common room, not in the private one they closed');
rollback;

begin; -- A seat from yesterday that nobody has cleared away.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.pass('14 hours');
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'the first timer of the day does not bring yesterday''s private seat back');
rollback;

begin; -- Closing it while the timer runs.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.focus(30);
select pg_temp.pass('10 min');
select exit_study_room();
select pg_temp.pass('10 min');
select pg_temp.check(pg_temp.room() = 'Den' and pg_temp.mins(:mia) = 20, 'while the timer runs the seat stays, and it counts');
select pg_temp.pass('11 min');
select pg_temp.check(my_study_room() is null and pg_temp.mins(:mia) = 30, 'they are out as soon as it is over, with all of it counted');
select pg_temp.stop();
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'and start the next in the common room');
rollback;

begin; -- Closing it in a break, and going on later.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.focus(60);
select pg_temp.pass('10 min');
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":20}]';
select exit_study_room();
select pg_temp.pass('6 min');
select pg_temp.check(my_study_room() is null, 'closing it in a break leaves the room');
update study_sessions set paused_at = null, paused_ms = 6 * 60000;
select pg_temp.pass('5 min');
select pg_temp.check(pg_temp.room() = 'The Common Room' and pg_temp.mins(:mia) = 15, 'going on seats them in the common room, and counts');
rollback;

begin; -- Between two slots, with the phone locked during the first.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.focus(30);
select pg_temp.pass('31 min');
select pg_temp.stop();
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'Den', 'the next slot goes on in the same room');
select pg_temp.pass('45 min');
select pg_temp.stop();
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'but not when they come back long after it was over');
rollback;

begin; -- The minutes after closing or logging out don't count, with the room's own timer running.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select control_room_timer((select id from study_rooms), 'start');
select pg_temp.pass('4 min');
select pg_temp.check(pg_temp.live(:mia) = 4, 'the room''s focus counts while they are there');
select exit_study_room();
select pg_temp.pass('4 min');
select pg_temp.check(pg_temp.room() = 'Den' and pg_temp.live(:mia) = 4, 'not in the minutes after they closed StudyBuddy');
select control_room_timer((select id from study_rooms), 'pause');
select control_room_timer((select id from study_rooms), 'resume');
select pg_temp.check(pg_temp.live(:mia) = 4, 'also when the room''s timer changes meanwhile');
select keep_study_seat((select id from study_rooms));
select pg_temp.check(pg_temp.live(:mia) = 4, 'nor when they come back');
select pg_temp.pass('4 min');
select pg_temp.check(pg_temp.live(:mia) = 8, 'and from then on it counts again');
select exit_study_room(true);
select pg_temp.pass('6 min');
select pg_temp.check(my_study_room() is null and pg_temp.live(:mia) = 8, 'logging out: the same');
rollback;

begin; -- Reopening it within the 5 minutes, and closing it again: the time starts over.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select exit_study_room();
select pg_temp.pass('4 min');
select keep_study_seat((select id from study_rooms));
select exit_study_room();
select pg_temp.pass('4 min');
select pg_temp.check(pg_temp.room() = 'Den', 'closing it a second time gives another 5 minutes');
rollback;

-- ------------------------------------------------------------------ moving on from the common room
begin;
set local role authenticated;
create function pg_temp.moved() returns jsonb language sql as $$
  select x -> 'moved' from jsonb_array_elements(list_study_rooms() -> 'rooms') x where (x ->> 'hall')::boolean $$;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.act(:noa);
select pg_temp.focus(60);
select pg_temp.check((select pg_temp.moved() ->> 'count' = '0'), 'nobody has moved on yet');
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.check((select pg_temp.moved() ->> 'count' = '1' and (pg_temp.moved() ->> 'you')::boolean), 'whoever moves to a private room still shows up in the common room');
select pg_temp.act(:mia);
select pg_temp.check((select pg_temp.moved() #>> '{faces,0,name}' = 'Noa' and pg_temp.moved() #>> '{faces,0,own,phase}' = 'focus' and not (pg_temp.moved() ->> 'you')::boolean
  and pg_temp.moved() #>> '{faces,0,room}' = 'Den' and jsonb_array_length(list_study_rooms() -> 'rooms') = 1), 'the others there see them and the name of their room, which is not in the list');
reset role;
insert into room_privacy (user_id, see_time, see_name) values (:noa, 'friends', 'friends') on conflict (user_id) do update set see_time = 'friends', see_name = 'friends';
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.check((select pg_temp.moved() #>> '{faces,0,name}' = 'Someone' and not pg_temp.moved() #> '{faces,0,own}' ? 'since' and pg_temp.moved() #>> '{faces,0,room}' is null), 'as far as they allow');
select block_user(:noa);
select pg_temp.check((select pg_temp.moved() ->> 'count' = '0'), 'but not someone they blocked');
select unblock_user(:noa);
select pg_temp.act(:noa);
select create_study_room('Club', 'public', 4, 25, 5);
select pg_temp.check((select pg_temp.moved() ->> 'count' = '1'), 'moving on once more changes nothing');
select leave_study_room();
select pg_temp.check(pg_temp.room() = 'The Common Room' and (select pg_temp.moved() ->> 'count' = '0'), 'leaving a public room while focusing leads back to the common room');
select join_study_room((select (x ->> 'id')::uuid from jsonb_array_elements(list_study_rooms() -> 'rooms') x where x ->> 'name' = 'Den'));
select exit_study_room();
select pg_temp.stop();
select pg_temp.pass('6 min');
select pg_temp.check((select pg_temp.moved() ->> 'count' = '0'), 'closing the app takes them out there, too');
select join_study_room((select (x ->> 'id')::uuid from jsonb_array_elements(list_study_rooms() -> 'rooms') x where x ->> 'name' = 'Den'));
select pg_temp.check((select pg_temp.moved() ->> 'count' = '1' and (pg_temp.moved() ->> 'you')::boolean and pg_temp.moved() #>> '{faces,0,room}' = 'Den'), 'who goes straight to another room shows up there, too');
select control_room_timer((my_study_room() ->> 'id')::uuid, 'start');
select pg_temp.check((select pg_temp.moved() #>> '{faces,0,own,phase}' = 'focus' and pg_temp.moved() ->> 'focusing' = '1'), 'focusing with the timer of that room');
reset role;
update study_rooms set created_at = now() - interval '9 days' where owner_id is null;
delete from study_room_members m using study_rooms r where r.id = m.room_id and r.owner_id is null;
insert into study_rooms (owner_id, name, privacy, capacity, created_at) values (null, 'The Common Room 2', 'public', 20, now() - interval '8 days');
select private.tidy_study_rooms();
select pg_temp.check((select array_agg(name) = '{The Common Room}' from study_rooms where owner_id is null), 'the first common room stays when nobody uses it, the second does not');
set local role authenticated;
select pg_temp.act(:noa);
rollback;

-- ------------------------------------------------------------------ the display name
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
insert into room_privacy (room_name) values ('Night Owl');
select pg_temp.check(my_study_room() #>> '{members,0,name}' = 'Night Owl', 'rooms show the display name');
select pg_temp.act(:noa);
select pg_temp.check((select list_study_rooms()::text like '%Night Owl%' and list_study_rooms()::text not like '%Mia%'), 'others see it, and not the first name');
select pg_temp.act(:mia);
update room_privacy set see_name = 'friends';
select pg_temp.act(:noa);
select pg_temp.check((select list_study_rooms()::text not like '%Night Owl%'), 'unless they hide their name');
select pg_temp.act(:mia);
update room_privacy set room_name = null;
select pg_temp.check(my_study_room() #>> '{members,0,name}' = 'Mia', 'without one it is the first name again');
select pg_temp.fails($$update room_privacy set room_name = ' '$$, 'not an empty one');
select pg_temp.fails($$update room_privacy set room_name = repeat('a', 25)$$, 'not a long one');
select pg_temp.fails($$update room_privacy set room_name = E'a\nb'$$, 'no line breaks');
select pg_temp.fails($$update room_privacy set room_name = E'a\u202Eb'$$, 'nothing that turns the text around');
update room_privacy set room_name = 'अनुदीप 🦉';
rollback;

-- ------------------------------------------------------------------ a locked phone
begin; -- With the room's own timer: 25 minutes and a break of 5.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
create temp table den as select (r ->> 'id')::uuid as id, r ->> 'inviteCode' as invite_code from (select my_study_room() as r) x;
select pg_temp.act(:noa);
select join_study_room(p_invite_code => (select invite_code from den));
select pg_temp.act(:mia);
select control_room_timer((select id from den), 'start');
select pg_temp.pass('3 min');
select pg_temp.act(:noa);
select keep_study_seat((select id from den));
select pg_temp.act(:mia);
select pg_temp.pass('17 min');
select pg_temp.check(pg_temp.room() = 'Den' and pg_temp.live(:mia) = 20, 'a locked phone keeps its seat in the round, and the time');
select pg_temp.act(:noa);
select pg_temp.check((select (m ->> 'quiet')::boolean and (m ->> 'hereUntil')::timestamptz = now() + interval '5 min'
  from jsonb_array_elements(my_study_room() -> 'members') m where m ->> 'id' = :mia), 'the others see it is there until the end of the round');
select control_room_timer((select id from den), 'pause');
select control_room_timer((select id from den), 'resume');
select pg_temp.check((select timer_started_at is not null and timer_paused_at is null from study_rooms), 'a quiet host does not keep them from the timer');
select pg_temp.act(:mia);
select pg_temp.pass('9 min');
select pg_temp.check(pg_temp.room() = 'Den' and pg_temp.live(:mia) = 25, 'five minutes more, which do not count');
select keep_study_seat((select id from den));
select pg_temp.pass('2 min');
select pg_temp.check(pg_temp.live(:mia) = 26, 'back in time, it goes on');
select keep_study_seat((select id from den));
select pg_temp.pass('3 hours');
select pg_temp.check(my_study_room() is null and pg_temp.live(:mia) = 50, 'a phone that never comes back gets the rest of its round, no more');
select pg_temp.act(:noa);
select join_study_room((select id from den));
select control_room_timer((select id from den), 'reset');
select control_room_timer((select id from den), 'start');
select pg_temp.check((select jsonb_array_length(my_study_room() -> 'members') = 1), 'and a new start does not bring it back');
rollback;

begin; -- Closing the app is not a locked phone.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select control_room_timer((select id from study_rooms), 'start');
select pg_temp.pass('2 min');
select exit_study_room();
select pg_temp.check((select my_study_room() #> '{members,0,hereUntil}' = 'null'), 'who closed the app is not shown as studying');
select pg_temp.pass('6 min');
select pg_temp.check(my_study_room() is null and pg_temp.live(:mia) = 2, 'closing the app in a round leaves after 5 minutes');
rollback;

begin; -- On a break of their own timer, and after it.
set local role authenticated;
select pg_temp.act(:mia);
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.focus(30);
select pg_temp.pass('10 min');
update study_sessions set paused_at = now(), segments = segments || '[{"kind":"pause","minutes":20}]';
select pg_temp.pass('24 min');
select pg_temp.check(pg_temp.room() = 'Den', 'a locked phone keeps its seat through the break they set, and 5 minutes');
update study_sessions set paused_at = null, paused_ms = 24 * 60000;
select pg_temp.check(pg_temp.room() = 'Den', 'going on, they are in the same room');
select pg_temp.pass('34 min');
select pg_temp.check(pg_temp.room() = 'Den' and pg_temp.live(:mia) = 30, 'and for 15 minutes after the timer is over, which do not count');
select pg_temp.stop();
select pg_temp.check(pg_temp.room() = 'Den', 'also after finishing it');
select pg_temp.focus(30);
select pg_temp.check(pg_temp.room() = 'Den', 'the next one goes on there');
select pg_temp.pass('46 min');
select pg_temp.check(my_study_room() is null, 'longer than that, and they are out');
rollback;

begin; -- The seat fails: the timer still starts, and counts.
create function pg_temp.broken() returns trigger language plpgsql as $$ begin raise exception 'broken'; end $$;
create trigger broken before insert on public.study_rooms for each row execute function pg_temp.broken();
set local role authenticated;
select pg_temp.act(:mia);
set local client_min_messages = error;
select pg_temp.focus(60);
select pg_temp.pass('10 min');
set local client_min_messages = notice;
select pg_temp.check(my_study_room() is null and pg_temp.mins(:mia) = 10, 'a seat that can''t be given costs nothing');
rollback;

set role anon;
select pg_temp.fails($$select join_any_study_room()$$, 'signed out, there is no seat');
reset role;
delete from auth.users where id in (:mia, :noa, :oli);
\o
\echo 'focus room checks passed'
