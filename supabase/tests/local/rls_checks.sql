-- Behaviour and RLS checks for the StudyBuddy schema. Run by run.sh after
-- the stub and the migrations. Every check raises on failure.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

-- Three users: Asha (A), Ben (B), Chen (C).
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'asha@example.com', '{"display_name":"Asha","timezone":"Asia/Kolkata"}'),
  ('00000000-0000-0000-0000-00000000000b', 'ben@example.com',  '{"timezone":"Not/AZone"}'),
  ('00000000-0000-0000-0000-00000000000c', 'chen@example.com', '{}');

create or replace function pg_temp.check(ok boolean, what text) returns void
language plpgsql as $$
begin
  if ok is not true then raise exception 'CHECK FAILED: %', what; end if;
  raise notice 'ok  %', what;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;

-- Runs a statement that must fail with the given SQLSTATE class prefix.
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

-- Profiles created by the auth trigger
select pg_temp.check((select display_name = 'Asha' and timezone = 'Asia/Kolkata'
  from profiles where id = '00000000-0000-0000-0000-00000000000a'), 'profile from metadata');
select pg_temp.check((select display_name = 'ben' and timezone = 'UTC'
  from profiles where id = '00000000-0000-0000-0000-00000000000b'), 'bad time zone falls back to UTC, name from email');
update profiles set username = 'ben_k' where id = '00000000-0000-0000-0000-00000000000b';
update profiles set username = 'chen' where id = '00000000-0000-0000-0000-00000000000c';

-- ===================== as Asha =====================
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

select pg_temp.check((select count(*) = 1 from profiles), 'Asha sees only her own profile');
select pg_temp.fails($$update profiles set timezone = 'Mars/Base' where id = auth.uid()$$, 'unknown time zone rejected');
select pg_temp.fails($$insert into profiles (id, display_name) values (gen_random_uuid(), 'x')$$, 'cannot insert profiles');

insert into subjects (id, name) values ('10000000-0000-0000-0000-000000000001', 'Physics');
insert into chapters (id, subject_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Thermodynamics'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Optics');
insert into topics (id, chapter_id, name) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'First law'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Entropy');
insert into topics (id, chapter_id, parent_topic_id, name) values
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 'Work done by gas');

select pg_temp.fails($$insert into topics (chapter_id, parent_topic_id, name) values
  ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'too deep')$$,
  'no subtopic under a subtopic');
select pg_temp.fails($$insert into topics (chapter_id, parent_topic_id, name) values
  ('20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'wrong chapter')$$,
  'subtopic must share its topic''s chapter');
select pg_temp.fails($$update topics set status = 'studied' where id = '30000000-0000-0000-0000-000000000002'$$,
  'studied needs studied_at');

update topics set status = 'studied', studied_at = now() where id in
  ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002');
select pg_temp.check((select topics_total = 2 and topics_studied = 2 from chapter_coverage
  where chapter_id = '20000000-0000-0000-0000-000000000001'), 'chapter coverage counts top-level topics');
select pg_temp.check((select chapters_total = 2 and chapters_studied = 1 and topics_studied = 2
  from subject_coverage where subject_id = '10000000-0000-0000-0000-000000000001'), 'subject coverage');

update topics set chapter_id = '20000000-0000-0000-0000-000000000002'
  where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.check((select chapter_id = '20000000-0000-0000-0000-000000000002' from topics
  where id = '30000000-0000-0000-0000-000000000003'), 'moving a topic moves its subtopics');

insert into revisions (id, topic_id, round, total_rounds, due_on) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 1, 5, current_date + 1);
select pg_temp.fails($$insert into revisions (topic_id, round, total_rounds, due_on) values
  ('30000000-0000-0000-0000-000000000002', 1, 5, current_date)$$, 'one row per topic and round');
select pg_temp.fails($$update revisions set outcome = 'got_it' where id = '40000000-0000-0000-0000-000000000001'$$,
  'outcome needs completed_at');

insert into plan_items (id, kind, title, plan_date, start_time, duration_minutes, subject_id, topic_id) values
  ('50000000-0000-0000-0000-000000000001', 'session', 'Entropy problems', current_date, '18:00', 50,
   '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002');
insert into plan_items (kind, title, due_at) values ('task', 'Lab report', now() + interval '2 days');
select pg_temp.fails($$insert into plan_items (kind, title) values ('session', 'no date')$$,
  'sessions and breaks need a date');

insert into study_sessions (id, technique, subject_id, topic_id, plan_item_id, started_at, ended_at, focus_seconds)
values ('60000000-0000-0000-0000-000000000001', 'pomodoro', '10000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001',
        '2026-12-19 19:00+00', '2026-12-19 19:50+00', 3000);
select pg_temp.check((select local_date = '2026-12-20' from study_sessions
  where id = '60000000-0000-0000-0000-000000000001'), 'local_date uses the profile time zone (00:30 in Kolkata)');
insert into study_sessions (technique) values ('stopwatch');
select pg_temp.fails($$insert into study_sessions (technique) values ('stopwatch')$$, 'only one open session');
select pg_temp.check((select focus_minutes = 50 and goal_minutes = 120 from daily_progress
  where day = '2026-12-20'), 'daily progress');

-- Deleting a topic keeps the session but clears the link.
delete from topics where id = '30000000-0000-0000-0000-000000000002';
select pg_temp.check((select topic_id is null and subject_id is not null from study_sessions
  where id = '60000000-0000-0000-0000-000000000001'), 'set null keeps user_id on composite keys');

insert into shared_status (presence, activity, today_minutes, goal_minutes)
values ('studying', 'Studying Thermodynamics', 50, 120);

-- Friend request to Ben by username
select pg_temp.check((select count(*) = 1 from find_profile_by_username('Ben_K ')), 'find by exact username');
select pg_temp.check((select count(*) = 0 from find_profile_by_username('ben')), 'no partial matches');
insert into friendships (addressee_id) values ('00000000-0000-0000-0000-00000000000b');
update friendships set status = 'accepted';
select pg_temp.check((select status = 'pending' from friendships), 'requester cannot accept');

insert into study_groups (id, name, invite_code) values
  ('70000000-0000-0000-0000-000000000001', 'JEE 2027', 'jee2027abc');
select pg_temp.check((select role = 'owner' from group_members
  where group_id = '70000000-0000-0000-0000-000000000001'), 'creator is owner member');
commit;

-- ===================== as Ben =====================
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';

select pg_temp.check((select count(*) = 0 from subjects), 'Ben cannot see Asha''s subjects');
select pg_temp.check((select count(*) = 0 from study_sessions), 'Ben cannot see Asha''s sessions');
select pg_temp.check((select count(*) = 0 from daily_progress), 'Ben cannot see Asha''s progress');
select pg_temp.fails($$insert into chapters (subject_id, name) values ('10000000-0000-0000-0000-000000000001', 'sneaky')$$,
  'Ben cannot add a chapter to Asha''s subject');
select pg_temp.fails($$insert into subjects (user_id, name) values ('00000000-0000-0000-0000-00000000000a', 'x')$$,
  'Ben cannot create rows as Asha');
select pg_temp.check((select count(*) = 1 from profiles where display_name = 'Asha'),
  'Ben sees who sent a pending request');
select pg_temp.check((select count(*) = 0 from shared_status), 'pending request does not share status');
select pg_temp.fails($$update friendships set requester_id = auth.uid()$$, 'only status can change');
update friendships set status = 'accepted';
select pg_temp.check((select responded_at is not null from friendships), 'accepting sets responded_at');
select pg_temp.check((select count(*) = 1 from shared_status), 'friends see shared status');
select pg_temp.check((select count(*) = 0 from study_groups), 'non-members cannot see the group');
commit;

-- ===================== as Chen =====================
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';

select pg_temp.check((select count(*) = 1 from profiles), 'Chen sees only himself');
select pg_temp.fails($$select join_group('nope')$$, 'bad invite code');
select pg_temp.fails($$insert into group_members (group_id, user_id) values
  ('70000000-0000-0000-0000-000000000001', auth.uid())$$, 'no direct join');
select pg_temp.check(join_group('jee2027abc') = '70000000-0000-0000-0000-000000000001', 'join with code');
select pg_temp.check((select count(*) = 2 from group_members), 'members see each other');
select pg_temp.check((select count(*) = 1 from shared_status), 'group mates see shared status');
select pg_temp.check((select count(*) = 2 from profiles), 'group mates see profiles');
delete from group_members where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.check((select count(*) = 2 from group_members), 'members cannot remove the owner');
update study_groups set max_members = 12;
select pg_temp.check((select max_members = 8 from study_groups), 'members cannot edit the group');
delete from group_members where user_id = auth.uid();
select pg_temp.check((select count(*) = 0 from shared_status), 'leaving ends sharing');
commit;

-- ===================== as anon =====================
begin;
set local role anon;
select pg_temp.fails($$select * from profiles$$, 'anon cannot read profiles');
select pg_temp.fails($$select join_group('jee2027abc')$$, 'anon cannot join groups');
commit;

\o
\echo 'All checks passed.'
