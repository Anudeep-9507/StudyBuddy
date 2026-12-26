-- Checks for the usernames everyone is given. Run by run.sh.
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

begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000901', 'u1@example.com', '{"display_name":"Maya Rao"}'),
  ('00000000-0000-0000-0000-000000000902', 'u2@example.com', '{"display_name":"José Núñez"}'),
  ('00000000-0000-0000-0000-000000000903', 'u3@example.com', '{"display_name":"आशा"}'),
  ('00000000-0000-0000-0000-000000000904', 'u4@example.com', '{"display_name":"Dr. K O''Brien"}'),
  ('00000000-0000-0000-0000-000000000905', 'u5@example.com', '{"full_name":"Wolfeschlegelsteinhausenbergerdorff Senior"}');
create temp view given as select right(id::text, 1) as n, username from public.profiles where id::text like '%-00000000090_';
select pg_temp.check((select username ~ '^maya[0-9]{4}$' from given where n = '1'), 'first name and four digits');
select pg_temp.check((select username ~ '^jose[0-9]{4}$' from given where n = '2'), 'accents come off');
select pg_temp.check((select username ~ '^student[0-9]{4}$' from given where n = '3'), 'a name in another script gets "student"');
select pg_temp.check((select username ~ '^brien[0-9]{4}$' from given where n = '4'), 'titles and initials are passed over');
select pg_temp.check((select username ~ '^wolfeschlegelste[0-9]{4}$' from given where n = '5'), 'a long name is cut');
select pg_temp.check(not exists (select 1 from public.profiles where username is null), 'nobody is without one');
select pg_temp.check((select private.new_username(null) ~ '^student[0-9]{4}$'), 'no name at all');

-- With all four digit ones taken it goes on to more digits.
create temp table full_names as select 'zed' || lpad(g::text, 4, '0') as u from generate_series(0, 9999) g;
alter table public.profiles disable trigger user;
alter table public.profiles drop constraint profiles_id_fkey;
insert into public.profiles (id, display_name, username) select gen_random_uuid(), 'Zed', u from full_names;
select pg_temp.check((select private.new_username('Zed') ~ '^zed[0-9]{5,}$'), 'a common name gets more digits');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000901';
update public.profiles set username = 'maya_studies' where id = '00000000-0000-0000-0000-000000000901';
select pg_temp.check((select username = 'maya_studies' from public.profiles where id = '00000000-0000-0000-0000-000000000901'), 'it can be changed');
select pg_temp.fails($$update public.profiles set username = null where id = '00000000-0000-0000-0000-000000000901'$$, 'but not removed');
select pg_temp.fails($$update public.profiles set username = 'zed0001' where id = '00000000-0000-0000-0000-000000000901'$$, 'nor set to someone else''s');
select pg_temp.fails($$select private.new_username('x')$$, 'the app can''t call the maker');
rollback;
\o
\echo 'username checks passed'
