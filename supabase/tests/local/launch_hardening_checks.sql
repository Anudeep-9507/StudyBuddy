-- What one account may write (migration launch_hardening). Rolled back at the end.
\set ON_ERROR_STOP on
begin;
create function pg_temp.check(p_ok boolean, p_what text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end; $$;
create function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when check_violation or program_limit_exceeded or insufficient_privilege then
    raise notice 'ok: % (%)', p_what, sqlerrm; return; end;
  raise exception 'FAILED: %', p_what;
end; $$;

\set ann '00000000-0000-0000-0000-0000000000c1'
insert into auth.users (id, email, raw_user_meta_data) values (:'ann', 'ann.limits@test.dev', '{"display_name":"Ann"}');
select set_config('request.jwt.claims', jsonb_build_object('sub', :'ann', 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :'ann', true);
set local role authenticated;

-- ---------- Sessions ----------
select pg_temp.refused(format('insert into public.study_sessions (technique, started_at, ended_at, paused_ms) values (%L, %s, %s, %s)', 'custom', x.a, x.b, x.c), x.what)
from (values
  ('now()', 'now()', '9000000000000000000', 'a pause of a million years'),
  ('now()', 'now()', '31536000000', 'a pause that ends next year'),
  ($q$'infinity'$q$, $q$'infinity'$q$, '0', 'a session at the end of time'),
  ($q$'-infinity'$q$, 'now()', '0', 'a session from the beginning of time'),
  ($q$'2099-01-01'$q$, 'null', '0', 'a session in the future'),
  ('now()', $q$'infinity'$q$, '0', 'a session that never ended')) as x(a, b, c, what);
select pg_temp.refused($q$insert into public.study_sessions (technique, started_at, ended_at, segments)
  select 'custom', now(), now(), jsonb_agg('{"kind":"focus","minutes":1}'::jsonb) from generate_series(1, 101)$q$, 'a plan of 101 parts');
select pg_temp.refused($q$insert into public.study_sessions (technique, started_at, ended_at, segments)
  values ('custom', now(), now(), jsonb_build_array(repeat('x', 20000)))$q$, 'a plan stuffed with text');
insert into public.study_sessions (technique, started_at, ended_at, segments, focus_seconds, paused_ms)
  values ('custom', now() - interval '2 hours', now(), '[{"kind":"focus","minutes":60},{"kind":"break","minutes":10}]', 3600, 600000);
select pg_temp.check((select count(*) = 1 from public.study_sessions), 'an ordinary session is kept');

-- ---------- The rest ----------
select pg_temp.refused($q$update public.profiles set avatar_url = 'https://evil.example/x.gif'$q$, 'a picture from anywhere');
select pg_temp.refused($q$update public.profiles set avatar_url = 'https://evil.example/.googleusercontent.com/x'$q$, 'a picture that pretends');
update public.profiles set avatar_url = 'https://lh3.googleusercontent.com/a/x=s96-c' where id = :'ann';
select pg_temp.refused($q$insert into public.routines (blocks, starts_on, filled_through)
  values (jsonb_build_array(jsonb_build_object('title', repeat('x', 200000))), current_date, current_date)$q$, 'a routine stuffed with text');
insert into public.subjects (name, position) select 'S' || n, n from generate_series(1, 200) n;
select pg_temp.refused($q$insert into public.subjects (name) values ('One more')$q$, 'the 201st subject');
select pg_temp.refused('truncate public.tests', 'emptying a table');
reset role;
select pg_temp.check(not exists (select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')), 'nobody can empty a table');
select pg_temp.check(not has_table_privilege('authenticated', 'public.daily_progress', 'insert'), 'views are only read');
rollback;
