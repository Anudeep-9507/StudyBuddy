-- Checks for co-study rooms and study mates. Run by run.sh.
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

-- Common rooms that focus sessions of the checks before this opened.
truncate public.study_rooms cascade;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000121', 'ana@example.com', '{"timezone":"UTC","display_name":"Ana Rao"}'),
  ('00000000-0000-0000-0000-000000000122', 'ben@example.com', '{"timezone":"UTC","display_name":"Ben Lee"}'),
  ('00000000-0000-0000-0000-000000000123', 'cy@example.com', '{"timezone":"UTC","display_name":"Cy Park"}');

begin;
create temp table ids (k text primary key, id uuid, code text);
grant all on ids to authenticated;
set local role authenticated;

-- Ana opens a private room for two.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000121';
insert into ids (k, id) values ('den', create_study_room('  The Den ', 'private', 2, 25, 5));
update ids set code = my_study_room() ->> 'inviteCode' where k = 'den';
select pg_temp.check((select name = 'The Den' and timer_started_at is null from study_rooms), 'a new room has a trimmed name and a stopped timer');
select pg_temp.check((select my_study_room() ->> 'name' = 'The Den' and jsonb_array_length(my_study_room() -> 'members') = 1), 'its creator is seated');
select pg_temp.check((select my_study_room() #>> '{members,0,name}' = 'Ana'), 'people go by first name');
select pg_temp.fails($$select create_study_room(' ', 'public', 8, 50, 10)$$, 'a room needs a name');
select pg_temp.fails($$select create_study_room('X', 'secret', 8, 50, 10)$$, 'privacy is public or private');
select pg_temp.fails($$select create_study_room('X', 'public', 21, 50, 10)$$, 'capacity has a limit');
select pg_temp.fails($$select create_study_room('X', 'public', 8, 1, 10)$$, 'focus has a minimum');
select pg_temp.fails($$insert into study_rooms (name) values ('Direct')$$, 'rooms are only made through the function');
select pg_temp.fails($$update study_rooms set capacity = 20$$, 'and only changed through one');

-- Ben can't see it or walk in, but the code lets him in.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000122';
select pg_temp.check(not exists (select 1 from study_rooms) and jsonb_array_length(list_study_rooms() -> 'rooms') = 0, 'a private room is hidden');
select pg_temp.fails($$select join_study_room((select id from ids where k = 'den'))$$, 'knowing the id is not enough');
select pg_temp.fails($$select join_study_room(null, 'wrongcode1')$$, 'nor a wrong code');
select pg_temp.fails($$select join_study_room()$$, 'nor nothing at all');
select set_config('realtime.topic', 'room:' || (select id from ids where k = 'den'), true);
select pg_temp.fails($$insert into realtime.messages (topic, extension) values (realtime.topic(), 'presence')$$, 'no presence from outside');
select pg_temp.check(not exists (select 1 from realtime.messages), 'no messages heard from outside');
select pg_temp.check((select i ->> 'name' = 'The Den' and i ->> 'host' = 'Ana' and i ->> 'count' = '1' and i #>> '{faces,0,name}' = 'Ana'
  and not (i ->> 'mine')::boolean and not (i ->> 'seated')::boolean
  from study_room_invite((select upper(code) from ids where k = 'den')) i), 'an invite shows the room before joining it');
select pg_temp.check((select not i ? 'inviteCode' and not i ? 'ownerId' from study_room_invite((select code from ids where k = 'den')) i), 'and no more than that');
select pg_temp.check(study_room_invite('wrongcode1') is null and study_room_invite(null) is null, 'a wrong code shows nothing');
select pg_temp.check(not exists (select 1 from study_rooms), 'looking at an invite takes no seat');
select join_study_room(null, (select upper(code) from ids where k = 'den'));
select pg_temp.check((select (i ->> 'seated')::boolean and i ->> 'count' = '2' from study_room_invite((select code from ids where k = 'den')) i), 'it knows who is in already');
select pg_temp.check((select jsonb_array_length(my_study_room() -> 'members') = 2), 'the code works, in any case');
select pg_temp.check((select count(*) > 0 from realtime.messages where event = 'members'), 'the room hears about it');
insert into realtime.messages (topic, extension) values (realtime.topic(), 'presence');
select pg_temp.fails($$insert into realtime.messages (topic, extension, event) values (realtime.topic(), 'broadcast', 'timer')$$, 'a member cannot fake a broadcast');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000123';
select pg_temp.fails($$select join_study_room(null, (select code from ids where k = 'den'))$$, 'a full room takes nobody else');

-- The timer: the host runs it, everyone else once the host is gone.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000122';
select pg_temp.fails($$select control_room_timer((select id from ids where k = 'den'), 'start')$$, 'a guest cannot start it while the host is here');
select pg_temp.fails($$select update_study_room((select id from ids where k = 'den'), 'Mine', 'public', 8, 25, 5)$$, 'nor change the room');
select pg_temp.fails($$select close_study_room((select id from ids where k = 'den'))$$, 'nor close it');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000121';
select control_room_timer((select id from ids where k = 'den'), 'start');
select pg_temp.check((select timer_started_at is not null and timer_version = 1 from study_rooms), 'the host starts it');
select control_room_timer((select id from ids where k = 'den'), 'start');
select pg_temp.check((select timer_version = 1 from study_rooms), 'a second start changes nothing');
select pg_temp.fails($$select control_room_timer((select id from ids where k = 'den'), 'explode')$$, 'unknown action');
select pg_temp.check((select payload ->> 'startedAt' is not null from realtime.messages where event = 'timer'), 'the room gets the timestamps');

-- 25 + 5: after 62 minutes it is focus again, round 3.
reset role;
update study_rooms set timer_started_at = now() - interval '62 minutes';
select pg_temp.check((select t.phase = 'focus' and t.round = 3 and t.started_at = now() - interval '2 minutes' from study_rooms r, private.room_phase(r) t), 'phases follow from the timestamps');
update study_rooms set timer_started_at = now() - interval '26 minutes';
select pg_temp.check((select t.phase = 'break' and t.round = 1 from study_rooms r, private.room_phase(r) t), 'a break after the focus');
set local role authenticated;
select control_room_timer((select id from ids where k = 'den'), 'skip');
select pg_temp.check((select timer_phase = 'focus' and timer_round = 2 from study_rooms), 'skipping a break starts the next round');
select control_room_timer((select id from ids where k = 'den'), 'pause');
select pg_temp.check((select timer_paused_at is not null from study_rooms), 'paused');
select control_room_timer((select id from ids where k = 'den'), 'resume');
select pg_temp.check((select timer_paused_at is null and timer_round = 2 from study_rooms), 'and resumed');
select pg_temp.fails($$select update_study_room((select id from ids where k = 'den'), 'The Den', 'private', 1, 25, 5)$$, 'capacity cannot go under two');
select update_study_room((select id from ids where k = 'den'), 'Den', 'private', 3, 25, 5);
select pg_temp.check((select timer_started_at is not null and name = 'Den' from study_rooms), 'a rename leaves the timer running');
select update_study_room((select id from ids where k = 'den'), 'Den', 'private', 3, 45, 15);
select pg_temp.check((select timer_started_at is null from study_rooms), 'new lengths stop it');

-- Desk notes.
select update_desk_note((select id from ids where k = 'den'), 'Physics', ' Chapter 4 ');
select pg_temp.check((select my_study_room() #>> '{members,0,note}' = 'Chapter 4'), 'a desk note shows on the tile');
select pg_temp.fails($$select update_desk_note((select id from ids where k = 'den'), 'Physics', repeat('x', 81))$$, 'and has a length');
insert into subjects (id, name) values ('00000000-0000-0000-0000-0000000001b1', 'Chemistry');
insert into study_sessions (subject_id, local_date) values ('00000000-0000-0000-0000-0000000001b1', current_date);

-- Leaving, coming back, and one seat at a time.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000122';
select pg_temp.check((select my_study_room() #>> '{members,0,subject}' = 'Chemistry'), 'a running focus session sets the subject');
select pg_temp.check((select count(*) = 0 from study_sessions), 'without opening up the session itself');
select leave_study_room();
select pg_temp.check(my_study_room() is null, 'left');
select pg_temp.check((select (list_study_rooms() #>> '{rooms,0,known}')::boolean), 'a private room stays listed for people who know it');
select pg_temp.fails($$select update_desk_note((select id from ids where k = 'den'), null, 'x')$$, 'no desk without a seat');
select join_study_room((select id from ids where k = 'den'));
select pg_temp.check(my_study_room() is not null, 'rejoined without the code');
insert into ids (k, id) values ('hall', create_study_room('Hall', 'public', 8, 50, 10));
select pg_temp.check((select my_study_room() ->> 'name' = 'Hall'), 'a new room moves the seat');
select pg_temp.check((select count(*) = 1 from study_room_members where user_id = auth.uid() and left_at is null), 'one seat at a time');

-- A lost connection: the seat runs out, the guest can run the timer, and the empty room's timer starts fresh.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000123';
select join_study_room((select id from ids where k = 'hall'));
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000122';
select control_room_timer((select id from ids where k = 'hall'), 'start');
reset role;
update study_room_members set last_seen_at = now() - interval '56 minutes' where user_id = '00000000-0000-0000-0000-000000000122';
set local role authenticated;
select pg_temp.check(my_study_room() is null and keep_study_seat((select id from ids where k = 'hall')) = 'lapsed', 'a stale seat cannot be renewed');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000123';
select pg_temp.check((select jsonb_array_length(my_study_room() -> 'members') = 1), 'and is not counted');
select control_room_timer((select id from ids where k = 'hall'), 'pause');
select pg_temp.check(keep_study_seat((select id from ids where k = 'hall'), true) = 'kept', 'a live seat renews');
select pg_temp.check(keep_study_seat((select id from ids where k = 'den')) = 'gone', 'no seat to keep in a room never joined');
reset role;
update study_room_members set last_seen_at = now() - interval '56 minutes' where room_id = (select id from ids where k = 'hall');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000122';
select join_study_room((select id from ids where k = 'hall'));
select pg_temp.check((select timer_started_at is null from study_rooms where name = 'Hall'), 'an abandoned timer is reset');

-- Study mates.
reset role;
create temp table told as select count(*) as n from realtime.messages where topic = 'rooms:lobby';
grant all on told to authenticated;
set local role authenticated;
insert into friendships (addressee_id) values ('00000000-0000-0000-0000-000000000121');
select pg_temp.check(list_study_mates() = '[]'::jsonb, 'a pending request is not a mate');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000121';
update friendships set status = 'accepted';
reset role;
select pg_temp.check((select count(*) from realtime.messages where topic = 'rooms:lobby') = (select n + 2 from told), 'sending and accepting a request tell the lobby');
select pg_temp.check((select bool_and(payload = '{}'::jsonb) from realtime.messages where topic = 'rooms:lobby'), 'without saying whose');
set local role authenticated;
select pg_temp.check((select list_study_mates() #>> '{0,roomName}' = 'Hall' and list_study_mates() #>> '{0,state}' = 'studying'), 'a mate in a public room');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000122';
select pg_temp.check((select list_study_mates() #>> '{0,subject}' = 'Chemistry'), 'a mate in a focus session');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000123';
select pg_temp.check(list_study_mates() = '[]'::jsonb, 'nobody else sees them');

-- Closing and cleaning up.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000121';
update study_sessions set ended_at = now() where ended_at is null;
select close_study_room((select id from ids where k = 'den'));
select pg_temp.check(not exists (select 1 from study_rooms where name = 'Den') and my_study_room() is null, 'closed for everyone');
reset role;
update study_rooms set created_at = now() - interval '9 days';
update study_room_members set last_seen_at = now() - interval '8 days', left_at = now() - interval '8 days';
set local role authenticated;
select leave_study_room();
select pg_temp.check(not exists (select 1 from study_rooms), 'an empty room goes');

set local request.jwt.claim.sub = '';
select pg_temp.fails($$select create_study_room('X', 'public', 8, 50, 10)$$, 'signed-out callers are refused');
set local role anon;
select pg_temp.fails($$select * from study_rooms$$, 'signed-out visitors have no access');
select pg_temp.fails($$select list_study_rooms()$$, 'nor to the directory');
select pg_temp.fails($$select study_room_invite('x')$$, 'nor to an invite');
rollback;
\o
\echo 'study room checks passed'
