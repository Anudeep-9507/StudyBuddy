-- The admin dashboard's functions (migration admin). Rolled back at the end.
\set ON_ERROR_STOP on
begin;
create function pg_temp.check(p_ok boolean, p_what text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end; $$;
create function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'ok: % (%)', p_what, sqlerrm; return; end;
  raise exception 'FAILED: %', p_what;
end; $$;
create function pg_temp.be(p_id text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_id, true);
end; $$;

\set boss '00000000-0000-0000-0000-0000000000a1'
\set ann  '00000000-0000-0000-0000-0000000000a2'
\set bob  '00000000-0000-0000-0000-0000000000a3'
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  (:'boss', 'boss@test.dev', '{"display_name":"Boss One"}', now()),
  (:'ann', 'ann@test.dev', '{"display_name":"Ann Lee"}', now()),
  (:'bob', 'bob@test.dev', '{"display_name":"Bob 100% Ray"}', null);
insert into private.admins (user_id) values (:'boss');
insert into public.subjects (id, user_id, name) values ('00000000-0000-0000-0000-0000000000b1', :'ann', 'Secret subject');
insert into public.study_sessions (user_id, technique, segments, started_at, ended_at, focus_seconds) values
  (:'ann', 'custom', '[{"kind":"focus","minutes":60}]', now() - interval '3 days', now() - interval '3 days' + interval '1 hour', 3600);

-- ---------- Everyone else is locked out ----------
select pg_temp.be(:'ann');
set local role authenticated;
select pg_temp.check(not public.is_admin(), 'a student is not an admin');
do $$
declare f record;
begin
  for f in select p.proname, (select string_agg(case t::regtype::text when 'uuid' then quote_literal('00000000-0000-0000-0000-0000000000a3') || '::uuid'
      when 'boolean' then 'true' when 'integer' then '1' else quote_literal('all') || '::text' end, ', ' order by o)
      from unnest(p.proargtypes) with ordinality a (t, o)) as args
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' loop
    begin
      execute format('select public.%I(%s)', f.proname, coalesce(f.args, ''));
      raise exception 'FAILED: % answered a student', f.proname using errcode = 'P0001';
    exception when insufficient_privilege then raise notice 'ok: % refuses a student (%)', f.proname, sqlerrm;
    end;
  end loop;
end $$;
select pg_temp.refused('select * from private.admins', 'students can''t read the admins');
select pg_temp.refused($q$insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000000a2')$q$, 'or make themselves one');
select pg_temp.refused($q$insert into public.announcements (message, ends_at) values ('x', now() + interval '1 day')$q$, 'or announce');
reset role;
set local role anon;
select pg_temp.refused('select public.is_admin()', 'signed out: no answer');
select pg_temp.refused('select public.admin_overview()', 'signed out: no numbers');
select pg_temp.refused('select * from public.announcements', 'signed out: no announcements');
reset role;
select pg_temp.check((select count(*) = 1 from private.admins where user_id = :'boss') and (select count(*) = 0 from private.admin_log), 'none of it did anything');

-- ---------- Numbers ----------
select pg_temp.be(:'boss');
set local role authenticated;
select pg_temp.check(public.is_admin(), 'the admin is one');
select pg_temp.check((select jsonb_array_length(o -> 'days') = 30 and (o ->> 'studied')::int >= 1 and (o ->> 'minutes')::int >= 60
  and (o ->> 'unconfirmed')::int >= 1 and (o ->> 'students')::int >= 3 from public.admin_overview() o), 'the overview counts');
select pg_temp.check((select (o -> 'steps' ->> 'focused')::int >= 1 and (o -> 'steps' ->> 'planned')::int >= 1 from public.admin_overview() o), 'and the first steps');
select pg_temp.check((select (r ->> 'total')::int = 1 and r #>> '{rows,0,name}' = 'Ann Lee' and (r #>> '{rows,0,weekMinutes}')::int = 60 from public.admin_students('ANN@test') r), 'search by email');
select pg_temp.check((select (r ->> 'total')::int = 1 from public.admin_students('100% r') r), 'a % is only a %');
select pg_temp.check((select (r ->> 'total')::int = 1 from public.admin_students('bob@test.dev', 'unconfirmed') r), 'filter: email not confirmed');
select pg_temp.check((select (r ->> 'total')::int = 0 from public.admin_students('ann@test.dev', 'quiet') r), 'filter: quiet');
select pg_temp.check((select position('Secret' in s::text) = 0 and (s ->> 'subjects')::int = 1 and (s ->> 'totalMinutes')::int = 60 from public.admin_student(:'ann') s), 'subjects are counted, not named');
select pg_temp.check(public.admin_student('00000000-0000-0000-0000-0000000000ff') is null, 'nobody by that id');

-- ---------- Changing an account ----------
select public.admin_update_student(:'ann', ' Ann Kim ', 'ANN_KIM', 'Annie');
select pg_temp.check((select s ->> 'name' = 'Ann Kim' and s ->> 'username' = 'ann_kim' and s ->> 'roomName' = 'Annie' from public.admin_student(:'ann') s), 'names change');
select public.admin_update_student(:'ann', 'Ann Kim', 'ann_kim', '');
select pg_temp.check((select s ->> 'roomName' is null from public.admin_student(:'ann') s), 'the room name can be cleared');
select pg_temp.refused($q$select public.admin_update_student('00000000-0000-0000-0000-0000000000a3', 'Bob', 'ann_kim', '')$q$, 'a taken username is refused');
select pg_temp.refused($q$select public.admin_update_student('00000000-0000-0000-0000-0000000000a3', ' ', 'bob_ray', '')$q$, 'an empty name is refused');
select public.admin_confirm_email(:'bob');
select pg_temp.check((select (s ->> 'confirmed')::boolean from public.admin_student(:'bob') s), 'an email is confirmed by hand');
select pg_temp.check((select e ->> 'email' = 'ann@test.dev' and e #>> '{subjects,0,name}' = 'Secret subject' and position('granted' in e::text) = 0 from public.admin_export_student(:'ann') e),
  'a copy of someone''s data is complete');

-- ---------- Suspending ----------
select pg_temp.refused($q$select public.admin_set_suspended('00000000-0000-0000-0000-0000000000a1', true)$q$, 'an admin can''t be suspended');
select pg_temp.refused($q$select public.admin_delete_student('00000000-0000-0000-0000-0000000000a1')$q$, 'or deleted');
reset role;
insert into auth.sessions (id, user_id) values (gen_random_uuid(), :'ann');
select pg_temp.be(:'ann');
set local role authenticated;
select public.join_any_study_room();
select pg_temp.be(:'boss');
select pg_temp.check((select (s -> 'room') is not null and s -> 'room' <> 'null' from public.admin_student(:'ann') s), 'she sits in a room');
select public.admin_set_suspended(:'ann', true);
select pg_temp.check((select (s ->> 'suspended')::boolean and s ->> 'room' is null from public.admin_student(:'ann') s), 'suspended, and out of the room');
select pg_temp.check((select (r ->> 'total')::int = 1 from public.admin_students('ann_kim', 'suspended') r), 'filter: suspended');
select pg_temp.be(:'ann');
select pg_temp.check((select count(*) = 0 from public.profiles) and (select count(*) = 0 from public.study_sessions), 'a page still open reads nothing');
select pg_temp.refused('select public.join_any_study_room()', 'and gets no seat');
select pg_temp.refused($q$insert into public.study_sessions (technique, segments, started_at) values ('stopwatch', '[]', now())$q$, 'and no timer');
reset role;
select pg_temp.check((select count(*) = 0 from auth.sessions where user_id = :'ann'), 'the login is gone');
select pg_temp.be(:'boss');
set local role authenticated;
select public.admin_set_suspended(:'ann', false);
select pg_temp.be(:'ann');
select pg_temp.check((select count(*) = 1 from public.profiles) and (select count(*) = 1 from public.study_sessions), 'let back in, with everything there');

-- ---------- Rooms ----------
select public.create_study_room('Rude name', 'public', 8, 50, 10) as public_room \gset
select pg_temp.be(:'boss');
select pg_temp.check((select count(*) = 1 from jsonb_array_elements(public.admin_rooms()) r where r ->> 'name' = 'Rude name' and r #>> '{host,name}' = 'Ann Kim' and (r ->> 'seated')::int = 1), 'rooms, with host and seats');
reset role;
select id as open_room from public.study_rooms where owner_id = :'ann' \gset
select id as common from public.study_rooms where owner_id is null limit 1 \gset
set local role authenticated;
select public.admin_rename_room(:'open_room', 'Quiet corner');
select pg_temp.check((select count(*) = 1 from jsonb_array_elements(public.admin_rooms()) r where r ->> 'name' = 'Quiet corner'), 'a room is renamed');
select pg_temp.refused(format('select public.admin_close_room(%L)', :'common'), 'the common room stays');
select pg_temp.refused(format('select public.admin_rename_room(%L, %L)', :'common', 'Mine'), 'and keeps its name');
select public.admin_close_room(:'open_room');
select pg_temp.check((select count(*) = 0 from jsonb_array_elements(public.admin_rooms()) r where r ->> 'id' = :'open_room'), 'a room is closed');
select pg_temp.be(:'ann');
select public.create_study_room('Hidden plans', 'private', 8, 50, 10);
select pg_temp.be(:'boss');
select pg_temp.check((select position('Hidden plans' in public.admin_rooms()::text) = 0 and count(*) = 1 from jsonb_array_elements(public.admin_rooms()) r
  where (r ->> 'private')::boolean and r #>> '{host,name}' = 'Ann Kim' and r -> 'people' = '[]' and (r ->> 'seated')::int = 1), 'a private room keeps its name and people to itself');
select pg_temp.check((select s -> 'room' = '{"name": null}' from public.admin_student(:'ann') s), 'on her page too');

-- ---------- Feedback ----------
select pg_temp.be(:'ann');
select public.send_feedback('idea', 'today', 'anonymous one');
select public.send_feedback('problem', 'rooms', 'shared one', true);
select pg_temp.be(:'boss');
select pg_temp.check((select count(*) = 1 from jsonb_array_elements(public.admin_feedback() -> 'rows') f where f ->> 'comment' = 'anonymous one' and f ->> 'from' is null), 'feedback without a name says so');
select f ->> 'id' as fb from jsonb_array_elements(public.admin_feedback() -> 'rows') f where f ->> 'comment' = 'shared one' and f #>> '{from,email}' = 'ann@test.dev' \gset
select public.admin_set_feedback_done(:'fb', true);
select pg_temp.check((select count(*) = 1 from jsonb_array_elements(public.admin_feedback(true) -> 'rows') f where f ->> 'id' = :'fb'), 'done moves it');
select public.admin_delete_feedback(:'fb');
select pg_temp.check((select count(*) = 0 from jsonb_array_elements(public.admin_feedback(true) -> 'rows') f where f ->> 'id' = :'fb'), 'and it can be deleted');

-- ---------- Announcements ----------
select public.admin_announce('First', 1);
select public.admin_announce('Second', 3);
select pg_temp.refused($q$select public.admin_announce('Forever', 400)$q$, 'an announcement ends');
select pg_temp.refused($q$select public.admin_announce('  ', 1)$q$, 'and says something');
select pg_temp.be(:'ann');
select pg_temp.check((select array_agg(message) = array['Second'] from public.announcements), 'students see the live one only');
select pg_temp.be(:'boss');
select public.admin_end_announcement();
select pg_temp.check((select count(*) = 0 from public.announcements), 'and nothing once it is taken down');

-- ---------- Deleting ----------
select public.admin_delete_student(:'ann');
reset role;
select pg_temp.check(not exists (select 1 from auth.users where id = :'ann') and not exists (select 1 from public.subjects where user_id = :'ann'), 'the account and its data are gone');
select pg_temp.check(position('Ann' in (select string_agg(coalesce(detail, ''), ' ') from private.admin_log)) = 0 and
  (select count(*) = 0 from private.admin_log where student_id = :'ann') and (select count(*) > 8 from private.admin_log), 'the log stays, without the name');
rollback;
