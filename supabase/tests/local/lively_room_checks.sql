-- Checks for what makes rooms lively: news, cheers, pairs, sprints, privacy, blocks, host controls. Run by run.sh.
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

-- Eleven minutes later, for invites only.
create or replace function pg_temp.back_date() returns void language sql security definer as $$
  update public.room_invites set created_at = created_at - interval '11 minutes';
$$;
grant execute on function pg_temp.back_date() to authenticated;

-- Time passes by moving everything back, without the triggers.
create or replace function pg_temp.pass(p interval) returns void
language plpgsql security definer as $$
begin
  set local session_replication_role = replica;
  update public.study_sessions set started_at = started_at - p, run_started_at = run_started_at - p, paused_at = paused_at - p, ended_at = ended_at - p;
  update public.study_spans set started_at = started_at - p, ended_at = ended_at - p;
  update public.study_rooms set timer_started_at = timer_started_at - p, timer_paused_at = timer_paused_at - p, created_at = created_at - p;
  update public.study_room_members set last_seen_at = last_seen_at - p, counted_until = counted_until - p, joined_at = joined_at - p, left_at = left_at - p;
  set local session_replication_role = origin;
end $$;
create or replace function pg_temp.act(p_user text) returns void
language sql as $$ select set_config('request.jwt.claim.sub', p_user, true) $$;
create or replace function pg_temp.mins(p_user text) returns numeric
language sql security definer as $$
  select coalesce(round(sum(extract(epoch from upper(x) - lower(x))) / 60, 1), 0) from unnest(private.studied(p_user::uuid, now() - interval '3 days', now())) x $$;
create or replace function pg_temp.focus(p_minutes integer) returns void
language sql as $$ insert into public.study_sessions (technique, segments, local_date)
  values ('custom', jsonb_build_array(jsonb_build_object('kind', 'focus', 'minutes', p_minutes)), current_date) $$;
create or replace function pg_temp.stop() returns void
language sql as $$ update public.study_sessions set ended_at = now(), focus_seconds = 60 where user_id = auth.uid() and ended_at is null $$;
create or replace function pg_temp.room() returns text
language sql as $$ select public.my_study_room() ->> 'name' $$;
create or replace function pg_temp.later(p interval) returns void
language plpgsql security definer as $$
begin
  perform pg_temp.pass(p);
  set local session_replication_role = replica;
  update public.room_events set created_at = created_at - p;
  update public.room_pairs set created_at = created_at - p, accepted_at = accepted_at - p;
  update public.room_sprints set starts_at = starts_at - p, ends_at = ends_at - p;
  set local session_replication_role = origin;
end $$;
-- One person of the caller's room, the news of a kind, and the room's id.
create or replace function pg_temp.see(p_user text) returns jsonb
language sql as $$ select m from jsonb_array_elements(public.my_study_room() -> 'members') m where m ->> 'id' = p_user $$;
create or replace function pg_temp.news(p_kind text) returns bigint
language sql as $$ select count(*) from jsonb_array_elements(public.my_study_room() -> 'events') e where e ->> 'kind' = p_kind $$;
create or replace function pg_temp.id() returns uuid
language sql as $$ select (public.my_study_room() ->> 'id')::uuid $$;
create or replace function pg_temp.live() returns void
language sql security definer as $$ update public.study_room_members set last_seen_at = now() where left_at is null $$;
create or replace function pg_temp.total() returns bigint
language sql as $$ select (public.my_study_room() ->> 'today')::bigint $$;

\set mia '''00000000-0000-0000-0000-000000000181'''
\set noa '''00000000-0000-0000-0000-000000000182'''
\set oli '''00000000-0000-0000-0000-000000000183'''
truncate public.study_rooms cascade;
insert into auth.users (id, email, raw_user_meta_data) values
  (:mia, 'mia@example.com', '{"display_name":"Mia Park","timezone":"UTC"}'),
  (:noa, 'noa@example.com', '{"display_name":"Noa Ray","timezone":"UTC"}'),
  (:oli, 'oli@example.com', '{"display_name":"Oli Fox","timezone":"UTC"}');

-- ------------------------------------------------------------------ news, totals, badges
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.act(:noa);
select pg_temp.focus(25);
select pg_temp.check(pg_temp.news('joined') = 2 and pg_temp.news('focus') = 2, 'the room hears who sat down and who started');
select pg_temp.check((select e ->> 'value' = '25' and e #>> '{actor,name}' = 'Noa' from jsonb_array_elements(my_study_room() -> 'events') with ordinality x(e, n) order by n desc limit 1), 'with first names and minutes');
select pg_temp.later('10 min');
select pg_temp.check(pg_temp.total() = 1200, 'two people for ten minutes are twenty together');
select pg_temp.check((pg_temp.see(:mia) ->> 'todaySeconds')::int = 600, 'everyone''s own day shows');
select pg_temp.live();
update study_sessions set paused_at = now() where user_id = auth.uid();
select pg_temp.check(pg_temp.news('break') = 1 and pg_temp.see(:noa) #>> '{own,phase}' = 'break', 'a break shows');
select pg_temp.later('4 min');
select pg_temp.check(pg_temp.total() = 1440, 'and doesn''t count');
select pg_temp.live();
update study_sessions set paused_at = null, paused_ms = 240000 where user_id = auth.uid();
select pg_temp.check(pg_temp.news('back') = 1, 'coming back shows');
select pg_temp.later('3 min');
select pg_temp.stop();
select pg_temp.check((select e ->> 'value' = '13' from jsonb_array_elements(my_study_room() -> 'events') e where e ->> 'kind' = 'done'), 'finishing tells the minutes that counted');
select pg_temp.focus(5);
select pg_temp.stop();
select pg_temp.check(pg_temp.news('done') = 1 and pg_temp.news('focus') = 3, 'a start that is stopped at once is no achievement');
select pg_temp.act(:mia);
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.later('9 min');
select pg_temp.live();
select pg_temp.stop();
select my_streak();
select pg_temp.check((select e ->> 'value' = '1' from jsonb_array_elements(my_study_room() -> 'events') e where e ->> 'kind' = 'day'), 'a day that counts for the streak is news, with the streak');
select pg_temp.check((pg_temp.see(:mia) #>> '{streak,days}')::int = 1 and (pg_temp.see(:mia) #>> '{streak,done}')::boolean, 'and shows on the desk');
reset role;
update user_streaks set longest_streak = 31 where user_id = :mia;
insert into study_days (user_id, day, starts_at, ends_at, status, completed_at, study_seconds) select :mia, current_date - 9, now() - interval '9 days', now() - interval '8 days', 'completed', now(), 60 * 3600;
set local role authenticated;
select pg_temp.check(pg_temp.see(:mia) -> 'badges' = '["streak-30", "hours-50"]', 'badges come from what someone did');
select pg_temp.check((my_study_room() #>> '{mine,hours}')::int = 60, 'and the next one is counted from there');
-- The hours stay with the room they were made in.
create temp table t as select pg_temp.total() as n, pg_temp.id() as id;
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.check(pg_temp.total() = 0, 'a new room starts at zero');
select join_study_room((select id from t));
select pg_temp.check(pg_temp.total() = (select n from t), 'and the old one keeps its total');
select pg_temp.focus(60);
select pg_temp.live();
select pg_temp.later('10 min');
select join_study_room((select id from study_rooms where name = 'Den'));
select pg_temp.check(pg_temp.total() = 0, 'switching in the middle of a focus leaves its time where it was');
select pg_temp.live();
select pg_temp.later('5 min');
select pg_temp.check(pg_temp.total() = 300, 'and goes on in the new room');
select control_room_timer(pg_temp.id(), 'start');
select pg_temp.live();
select pg_temp.later('5 min');
select pg_temp.check(pg_temp.total() = 600, 'two timers at once count once');
select join_study_room((select id from t));
select pg_temp.check(pg_temp.total() = (select n from t) + 600, 'the old one got its ten minutes');
rollback;

-- ------------------------------------------------------------------ cheers and nudges
begin;
set local role authenticated;
select pg_temp.act(:oli);
select pg_temp.fails($$select room_signal('clap')$$, 'no cheering without a seat');
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.act(:noa);
select join_any_study_room();
select room_signal('clap', :mia);
select room_signal('fire');
select pg_temp.check(pg_temp.news('clap') = 1 and pg_temp.news('fire') = 1 and pg_temp.see(:mia) ->> 'cheers' = '1', 'a cheer reaches a person or the room');
select pg_temp.fails($$select room_signal('hello')$$, 'only the known ones');
select pg_temp.fails($$select room_signal('nudge')$$, 'a nudge is for one person');
select pg_temp.fails($$select room_signal('clap', auth.uid())$$, 'not for oneself');
select pg_temp.fails($$select room_signal('clap', '00000000-0000-0000-0000-000000000183')$$, 'nor someone who isn''t there');
select pg_temp.fails($$select room_signal('nudge', '00000000-0000-0000-0000-000000000181')$$, 'someone who focuses is left alone');
select room_signal('clap', :mia) from generate_series(1, 5);
select pg_temp.fails($$select room_signal('clap', '00000000-0000-0000-0000-000000000181')$$, 'there is a limit');
select pg_temp.act(:mia);
select room_signal('nudge', :noa);
select pg_temp.check(pg_temp.news('nudge') = 1, 'whoever nudged sees it');
select pg_temp.fails($$select room_signal('nudge', '00000000-0000-0000-0000-000000000182')$$, 'once in a while');
select pg_temp.act(:noa);
select pg_temp.check(pg_temp.news('nudge') = 1, 'and the one who was nudged');
select pg_temp.act(:oli);
select join_any_study_room();
select pg_temp.check(pg_temp.news('nudge') = 0 and pg_temp.news('clap') = 6, 'nobody else hears of a nudge');
select pg_temp.fails($$select count(*) from room_events$$, 'the news can''t be read directly');
select pg_temp.fails($$insert into room_events (room_id, actor_id, kind) values (pg_temp.id(), auth.uid(), 'done')$$, 'or made up');
rollback;

-- ------------------------------------------------------------------ pairs
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.act(:oli);
select pg_temp.focus(60);
select pg_temp.act(:noa);
select pg_temp.focus(60);
select ask_pair(:mia);
select pg_temp.check(my_study_room() -> 'pairAsked' ? :mia, 'a request is on its way');
select pg_temp.fails($$select ask_pair('00000000-0000-0000-0000-000000000181')$$, 'once');
select pg_temp.act(:oli);
select pg_temp.check(jsonb_array_length(my_study_room() -> 'pairAsks') = 0, 'others don''t see it');
select pg_temp.fails($$select answer_pair((select id from room_pairs), true)$$, 'nor can they reach it');
select pg_temp.act(:mia);
select pg_temp.check(my_study_room() #>> '{pairAsks,0,from}' = :noa, 'the other one sees it');
select answer_pair((my_study_room() #>> '{pairAsks,0,id}')::uuid, true);
select pg_temp.check(my_study_room() #>> '{pair,with}' = :noa and pg_temp.see(:noa) ->> 'pairWith' = :mia and pg_temp.news('pair') = 1, 'yes makes a pair');
select pg_temp.later('4 min');
select pg_temp.check((my_study_room() #>> '{pair,seconds}')::int = 240, 'their time together counts up');
select pg_temp.check((pg_temp.see(:noa) ->> 'daysTogether')::int = 0, 'nothing recorded yet');
select pg_temp.live();
select pg_temp.stop();
select pg_temp.act(:noa);
select pg_temp.stop();
select pg_temp.check((pg_temp.see(:mia) ->> 'daysTogether')::int = 1, 'the day they studied together is remembered');
-- Asking each other is a yes, and a new pair ends the old one.
select ask_pair(:oli);
select pg_temp.act(:oli);
select ask_pair(:noa);
select pg_temp.check(my_study_room() #>> '{pair,with}' = :noa and pg_temp.see(:mia) ->> 'pairWith' is null, 'asking each other makes a pair and ends the one before');
select end_pair();
select pg_temp.check(my_study_room() -> 'pair' = 'null', 'either can end it');
-- No is silent.
select pg_temp.act(:mia);
select ask_pair(:oli);
select pg_temp.act(:oli);
select answer_pair((my_study_room() #>> '{pairAsks,0,id}')::uuid, false);
select pg_temp.act(:mia);
select pg_temp.check(my_study_room() -> 'pairAsked' ? :oli, 'a no looks like no answer');
select pg_temp.live();
select pg_temp.later('3 min');
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.later('4 min');
select ask_pair(:noa);
select pg_temp.act(:noa);
create temp table ask as select (my_study_room() #>> '{pairAsks,0,id}')::uuid as id;
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.fails($$select answer_pair((select id from ask), true)$$, 'a request runs out');
rollback;

-- ------------------------------------------------------------------ sprints
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select start_sprint(15);
select pg_temp.act(:noa);
select pg_temp.focus(60);
select pg_temp.check(start_sprint(50) = (my_study_room() #>> '{sprint,id}')::uuid and my_study_room() #>> '{sprint,minutes}' = '15', 'a second start joins the first');
select pg_temp.act(:oli);
select pg_temp.focus(60);
select pg_temp.later('4 min');
select pg_temp.fails($$select join_sprint((my_study_room() #>> '{sprint,id}')::uuid)$$, 'too late to join');
select pg_temp.act(:noa);
select pg_temp.live();
select pg_temp.stop();
select pg_temp.act(:mia);
select finish_sprint((my_study_room() #>> '{sprint,id}')::uuid);
select pg_temp.check(not (my_study_room() #>> '{sprint,finished}')::boolean, 'it isn''t over before its end');
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.live();
select pg_temp.act(:oli);
select finish_sprint((my_study_room() #>> '{sprint,id}')::uuid);
select pg_temp.check(not (my_study_room() #>> '{sprint,finished}')::boolean, 'only those in it wrap it up');
select pg_temp.act(:mia);
select finish_sprint((my_study_room() #>> '{sprint,id}')::uuid), finish_sprint((my_study_room() #>> '{sprint,id}')::uuid);
select pg_temp.check((select jsonb_object_agg(p ->> 'name', p -> 'madeIt') = '{"Mia": true, "Noa": false}' from jsonb_array_elements(my_study_room() #> '{sprint,people}') p), 'who focused made it, who stopped didn''t');
select pg_temp.check(pg_temp.news('sprint_done') = 1 and pg_temp.see(:mia) -> 'badges' = '["sprint-1"]' and (my_study_room() #>> '{mine,sprints}')::int = 1, 'once, with a badge');
select pg_temp.act(:noa);
select create_study_room('Den', 'private', 4, 25, 5);
select pg_temp.fails($$select start_sprint(25)$$, 'a room with a timer has no sprints');
select pg_temp.act(:mia);
select pg_temp.fails($$select start_sprint(20)$$, 'three lengths');
rollback;

-- ------------------------------------------------------------------ privacy
begin;
set local role authenticated;
select pg_temp.act(:mia);
insert into subjects (id, name) values ('00000000-0000-0000-0000-0000000001e1', 'Chemistry');
insert into study_sessions (subject_id, technique, segments, local_date) values ('00000000-0000-0000-0000-0000000001e1', 'custom', '[{"kind":"focus","minutes":60}]', current_date);
select update_desk_note(pg_temp.id(), null, 'my note');
select my_streak();
select pg_temp.act(:noa);
select pg_temp.focus(60);
select pg_temp.check((select (m ->> 'named')::boolean and m ->> 'subject' is null and m ->> 'note' is null and m ->> 'todaySeconds' is not null and m -> 'streak' <> 'null' and (m ->> 'canAsk')::boolean from pg_temp.see(:mia) m), 'by default strangers see the name and the clock, not the subject');
select pg_temp.check((select count(*) = 1 from study_room_members), 'nor can they read it from the table');
select pg_temp.fails($$select invite_code from study_rooms$$, 'nor the room''s code');
select pg_temp.check(not exists (select 1 from room_privacy), 'or someone''s settings');
-- Everything off.
select pg_temp.act(:mia);
insert into room_privacy (see_name, see_subject, see_time, see_streak, who_cheer, who_ask, show_mates) values ('friends', 'nobody', 'nobody', 'nobody', 'nobody', 'nobody', false);
select pg_temp.check(pg_temp.see(:mia) ->> 'subject' = 'Chemistry' and pg_temp.see(:mia) ->> 'name' = 'Mia', 'they see their own things');
select pg_temp.live();
select pg_temp.later('6 min');
select pg_temp.stop();
select pg_temp.focus(60);
select pg_temp.act(:noa);
select pg_temp.check((select m ->> 'name' = 'Someone' and not (m ->> 'named')::boolean and m ->> 'avatarUrl' is null and m ->> 'todaySeconds' is null and m -> 'streak' = 'null' and m -> 'badges' = '[]'
  and not (m ->> 'canCheer')::boolean and not (m ->> 'canAsk')::boolean and m #>> '{own,phase}' = 'focus' and not m -> 'own' ? 'since' from pg_temp.see(:mia) m), 'turned off, a stranger sees that someone focuses');
select pg_temp.check((select bool_and(e #>> '{actor,name}' = 'Someone' and e ->> 'value' is null) from jsonb_array_elements(my_study_room() -> 'events') e where e #>> '{actor,id}' = :mia) and pg_temp.news('done') = 0, 'and in the news too');
select pg_temp.check(not exists (select 1 from jsonb_array_elements(list_study_rooms() #> '{rooms,0,faces}') f where f ->> 'name' = 'Mia'), 'and in the directory');
select pg_temp.check((select count(*) = 0 from jsonb_array_elements(study_room_invite(my_study_room() ->> 'inviteCode') -> 'faces') f where f ->> 'name' = 'Mia'), 'and on an invite');
select pg_temp.fails($$select room_signal('clap', '00000000-0000-0000-0000-000000000181')$$, 'no cheers');
select pg_temp.fails($$select ask_pair('00000000-0000-0000-0000-000000000181')$$, 'no pair requests');
select pg_temp.fails($$insert into friendships (addressee_id) values ('00000000-0000-0000-0000-000000000181')$$, 'no friend requests');
reset role;
insert into friendships (requester_id, addressee_id, status) values (:mia, :noa, 'accepted');
set local role authenticated;
select pg_temp.check((select m ->> 'name' = 'Mia' and m ->> 'subject' is null and m ->> 'todaySeconds' is null and m ->> 'friend' = 'friends' from pg_temp.see(:mia) m), 'nobody means friends as well');
select pg_temp.check((select x ->> 'state' = 'away' and x ->> 'minutesToday' is null and not (x ->> 'inRoom')::boolean from (select list_study_mates() -> 0 x) l), 'a friend outside sees them away');
select pg_temp.act(:mia);
update room_privacy set see_subject = 'friends', show_mates = true, see_time = 'friends';
select pg_temp.act(:noa);
select pg_temp.check(pg_temp.see(:mia) ->> 'todaySeconds' is not null and (select x ->> 'state' = 'studying' and x ->> 'roomName' = 'The Common Room' from (select list_study_mates() -> 0 x) l), 'opened for friends, a friend sees it again');
select pg_temp.act(:oli);
select join_any_study_room();
select pg_temp.check(pg_temp.see(:mia) ->> 'todaySeconds' is null, 'and a stranger doesn''t');
-- Inside a private room.
select pg_temp.act(:mia);
update room_privacy set see_name = 'known', see_subject = 'known', see_time = 'known';
create temp table den as select create_study_room('Den', 'private', 4, 25, 5) as id;
grant select on den to authenticated;
select update_desk_note((select id from den), null, 'my note');
create temp table code as select my_study_room() ->> 'inviteCode' as code;
select pg_temp.act(:oli);
select join_study_room(null, (select code from code));
select pg_temp.check((select m ->> 'name' = 'Mia' and m ->> 'note' = 'my note' and m ->> 'todaySeconds' is not null and m -> 'streak' = 'null' from pg_temp.see(:mia) m), 'a private room counts as people they know');
rollback;

-- ------------------------------------------------------------------ requests, and blocking
begin;
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.focus(60);
select pg_temp.act(:noa);
select pg_temp.focus(60);
insert into friendships (addressee_id) values (:mia);
select pg_temp.check((select r #>> '{0,person,name}' = 'Mia' and r #>> '{0,person,username}' = '' from sent_friend_requests() r) and not exists (select 1 from profiles where id = :mia), 'a request shows the sender no more than the room does');
select pg_temp.check(pg_temp.see(:mia) ->> 'friend' = 'asked', 'and that it was sent');
select ask_pair(:mia);
select pg_temp.act(:mia);
select pg_temp.check(exists (select 1 from profiles where id = :noa) and pg_temp.see(:noa) ->> 'friend' = 'asking', 'who receives it sees who asks');
select block_user(:noa);
select pg_temp.check((select (m ->> 'blocked')::boolean and m ->> 'name' = 'Someone' and not (m ->> 'canCheer')::boolean from pg_temp.see(:noa) m) and jsonb_array_length(my_study_room() -> 'pairAsks') = 0, 'a block hides them');
select pg_temp.check((select label = 'Noa' from user_blocks) and not exists (select 1 from friendships), 'is listed, and ends requests');
select pg_temp.act(:noa);
select pg_temp.check((select m ->> 'name' = 'Someone' and m ->> 'todaySeconds' is null from pg_temp.see(:mia) m) and not exists (select 1 from user_blocks), 'both ways, without saying who blocked whom');
select pg_temp.check((select count(*) = 0 from jsonb_array_elements(my_study_room() -> 'events') e where e #>> '{actor,id}' = :mia), 'the news too');
select pg_temp.fails($$select room_signal('clap', '00000000-0000-0000-0000-000000000181')$$, 'no cheers');
select pg_temp.fails($$select ask_pair('00000000-0000-0000-0000-000000000181')$$, 'no pairs');
select pg_temp.fails($$insert into friendships (addressee_id) values ('00000000-0000-0000-0000-000000000181')$$, 'no requests');
select pg_temp.check((select count(*) = 0 from find_profile_by_username((select username from profiles where id = :mia))), 'and can''t be found');
-- They don't end up in one hall again.
select pg_temp.stop();
reset role;
update study_room_members set left_at = now(), last_seen_at = now() - interval '1 minute' where user_id = :noa;
set local role authenticated;
select pg_temp.focus(60);
select pg_temp.check(pg_temp.room() = 'The Common Room 2', 'the next seat is in another hall');
-- Rooms of the one who blocked.
select pg_temp.act(:mia);
create temp table club as select create_study_room('Club', 'public', 4, 25, 5) as id;
create temp table clubcode as select my_study_room() ->> 'inviteCode' as code;
select pg_temp.act(:noa);
select pg_temp.fails($$select join_study_room((select id from club))$$, 'their rooms are closed');
select pg_temp.fails($$select join_study_room(null, (select code from clubcode))$$, 'with a code as well');
select pg_temp.check(study_room_invite((select code from clubcode)) is null and not exists (select 1 from jsonb_array_elements(list_study_rooms() -> 'rooms') r where r ->> 'name' = 'Club'), 'and don''t show');
select pg_temp.act(:mia);
select unblock_user(:noa);
select pg_temp.act(:noa);
select join_study_room((select id from club));
select pg_temp.check(pg_temp.see(:mia) ->> 'name' = 'Mia', 'unblocking brings it back');
-- Blocking someone in one's own room takes them out, and they go on elsewhere.
select pg_temp.act(:mia);
select block_user(:noa);
select pg_temp.check(pg_temp.see(:noa) is null, 'blocked in their own room, someone is out');
select pg_temp.act(:noa);
select pg_temp.check(pg_temp.room() like 'The Common Room%', 'and keeps counting in a hall');
rollback;
begin; -- Blocking the host of the room one sits in.
set local role authenticated;
select pg_temp.act(:mia);
create temp table club as select create_study_room('Club', 'public', 4, 25, 5) as id;
select pg_temp.act(:noa);
select join_study_room((select id from club));
select pg_temp.focus(60);
select block_user(:mia);
select pg_temp.check(pg_temp.room() = 'The Common Room', 'blocking the host takes one out of their room');
rollback;

-- ------------------------------------------------------------------ the host
begin;
set local role authenticated;
select pg_temp.act(:mia);
create temp table den as select create_study_room('Den', 'private', 4, 25, 5) as id;
create temp table dencode as select my_study_room() ->> 'inviteCode' as code;
select pg_temp.act(:noa);
select join_study_room(null, (select code from dencode));
select pg_temp.fails($$select set_room_rules((select id from den), true, true, 'host', 'host')$$, 'only the host sets the rules');
select pg_temp.fails($$select remove_from_room((select id from den), '00000000-0000-0000-0000-000000000181')$$, 'removes people');
select pg_temp.fails($$select renew_room_code((select id from den))$$, 'changes the code');
select pg_temp.fails($$select hand_over_room((select id from den), auth.uid())$$, 'and hands over');
select pg_temp.check(list_removed((select id from den)) = '[]', 'or sees who was removed');
select pg_temp.act(:mia);
select set_room_rules((select id from den), true, false, 'everyone', 'host');
select pg_temp.fails($$select set_room_rules((select id from den), true, true, 'nobody', 'host')$$, 'known values only');
select pg_temp.fails($$select set_room_rules((select id from den), null, true, 'host', 'host')$$, 'and all of them');
select pg_temp.check(my_study_room() ->> 'inviteCode' is not null, 'the host can invite');
select pg_temp.act(:noa);
select pg_temp.check(my_study_room() ->> 'inviteCode' is null and (my_study_room() #>> '{rules,locked}')::boolean, 'others can''t when the host says so');
select pg_temp.fails($$select room_signal('clap', '00000000-0000-0000-0000-000000000181')$$, 'reactions can be off');
select control_room_timer((select id from den), 'start');
select pg_temp.check(my_study_room() #>> '{timer,startedAt}' is not null, 'everyone can run the timer when the host lets them');
select pg_temp.act(:oli);
select pg_temp.fails($$select join_study_room(null, (select code from dencode))$$, 'nobody new in a locked room');
select pg_temp.check((select (i ->> 'locked')::boolean from study_room_invite((select code from dencode)) i), 'the invite says it');
select pg_temp.act(:noa);
select leave_study_room();
select join_study_room((select id from den));
select pg_temp.check(pg_temp.room() = 'Den', 'who was in can come back');
-- Removing someone in the middle of a focus.
select pg_temp.focus(60);
select pg_temp.later('4 min');
select pg_temp.act(:mia);
select pg_temp.live();
select remove_from_room((select id from den), :noa);
select pg_temp.fails($$select remove_from_room((select id from den), auth.uid())$$, 'not oneself');
select pg_temp.check(pg_temp.see(:noa) is null and list_removed((select id from den)) #>> '{0,name}' = 'Noa', 'the host can remove someone');
select pg_temp.check(pg_temp.total() >= 240, 'their time stays in the total');
select pg_temp.act(:noa);
select pg_temp.check(pg_temp.room() = 'The Common Room' and keep_study_seat((select id from den)) = 'removed', 'who goes on in a hall, and is told');
select pg_temp.live();
select pg_temp.later('4 min');
select pg_temp.check(pg_temp.mins(:noa) = 8, 'without losing a minute');
select pg_temp.fails($$select join_study_room((select id from den))$$, 'they can''t come back');
select pg_temp.fails($$select join_study_room(null, (select code from dencode))$$, 'with the code either');
select pg_temp.check(study_room_invite((select code from dencode)) is null and not exists (select 1 from study_rooms where name = 'Den'), 'or see it');
select pg_temp.act(:mia);
select let_back_in((select id from den), :noa);
select pg_temp.act(:noa);
select join_study_room((select id from den));
select pg_temp.check(pg_temp.room() = 'Den', 'until the host lets them');
-- A new code, and a new host.
select pg_temp.act(:mia);
select set_room_rules((select id from den), false, true, 'host', 'everyone');
create temp table newcode as select renew_room_code((select id from den)) as code;
select pg_temp.act(:oli);
select pg_temp.fails($$select join_study_room(null, (select code from dencode))$$, 'an old code stops working');
select join_study_room(null, (select code from newcode));
select pg_temp.act(:mia);
select hand_over_room((select id from den), :oli);
select pg_temp.check(my_study_room() ->> 'ownerId' = :oli and pg_temp.news('host') = 1, 'the room has a new host');
select pg_temp.fails($$select renew_room_code((select id from den))$$, 'the old one isn''t any more');
rollback;

-- ------------------------------------------------------------------ inviting friends
begin;
insert into friendships (requester_id, addressee_id, status) values (:mia, :noa, 'accepted');
set local role authenticated;
select pg_temp.act(:mia);
select pg_temp.fails(format('select invite_friend(%L)', :noa), 'nobody is invited to no room');
create temp table party as select create_study_room('Party', 'private', 2, 25, 5) as id;
select pg_temp.fails(format('select invite_friend(%L)', :oli), 'strangers aren''t invited');
select pg_temp.fails(format('select invite_friend(%L)', :mia), 'nor are you');
select invite_friend(:noa);
select pg_temp.fails(format('select invite_friend(%L)', :noa), 'not twice in a row');
select pg_temp.check(my_room_invites() = '[]', 'the sender has none');
select pg_temp.fails($$select * from room_invites$$, 'nobody reads the table');
select pg_temp.act(:oli);
select pg_temp.check(my_room_invites() = '[]', 'nor does anyone else');
select pg_temp.act(:noa);
select pg_temp.check(jsonb_array_length(my_room_invites()) = 1 and my_room_invites() #>> '{0,room}' = 'Party' and my_room_invites() #>> '{0,from}' = 'Mia', 'the friend has the invite');
select answer_room_invite(my_room_invites() #>> '{0,code}');
select pg_temp.check(my_room_invites() = '[]', 'not now');
select pg_temp.act(:mia);
select pg_temp.fails(format('select invite_friend(%L)', :noa), 'and no asking again at once');
select pg_temp.back_date();
select invite_friend(:noa);
select pg_temp.act(:noa);
create temp table card as select my_room_invites() #>> '{0,code}' as code;
select join_study_room(null, (select code from card));
select pg_temp.check(pg_temp.room() = 'Party' and my_room_invites() = '[]', 'the invite opens a private room, and is gone');
select pg_temp.fails(format('select invite_friend(%L)', :mia), 'someone who is there isn''t invited');
select leave_study_room();
select pg_temp.check(my_room_invites() = '[]', 'nor back after leaving');
select pg_temp.act(:mia);
select pg_temp.back_date();
select invite_friend(:noa);
select leave_study_room();
select pg_temp.act(:noa);
select pg_temp.check(my_room_invites() = '[]', 'no invite to a room its sender left');
select pg_temp.act(:mia);
select join_study_room((select id from party));
select pg_temp.back_date();
select set_room_rules((select id from party), true, true, 'host', 'host');
select invite_friend(:noa);
select pg_temp.check(true, 'who has been there can be invited to a locked room');
rollback;

set role anon;
select pg_temp.fails($$select room_signal('clap')$$, 'signed out, there are no cheers');
select pg_temp.fails($$select block_user(null)$$, 'or blocks');
select pg_temp.fails($$select count(*) from room_privacy$$, 'or settings');
reset role;
delete from auth.users where id in (:mia, :noa, :oli);
\o
\echo lively room checks passed
