-- Checks for streak goals. Run by run.sh.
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

-- Studies half an hour on some days before today, counted back, and brings the streak up to now.
create or replace function pg_temp.study(p_user uuid, variadic p_ago integer[]) returns void
language sql as $$
  insert into public.study_spans (user_id, source, started_at, ended_at)
  select p_user, 'focus', d.at + interval '1 hour', d.at + interval '1 hour 31 minutes'
  from unnest(p_ago) n, lateral (select ((now() at time zone 'UTC')::date - n)::timestamp at time zone 'UTC' as at) d;
$$;
-- Starts the streak over from some days ago, as if nobody had looked since.
create or replace function pg_temp.asleep(p_user uuid, p_ago integer) returns void
language sql as $$
  delete from public.study_days where user_id = p_user;
  delete from public.user_streaks where user_id = p_user;
  insert into public.user_streaks (user_id, day) values (p_user, (now() at time zone 'UTC')::date - p_ago);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000141', 'mia@example.com', '{"timezone":"UTC"}'),
  ('00000000-0000-0000-0000-000000000142', 'noa@example.com', '{"timezone":"UTC"}');
\set mia '''00000000-0000-0000-0000-000000000141'''
\set noa '''00000000-0000-0000-0000-000000000142'''

-- ------------------------------------------------------------------ setting and changing
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :mia, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :mia, true);
select pg_temp.check(my_streak() -> 'goal' = 'null'::jsonb and my_streak() ->> 'goalsReached' = '0', 'nobody has a goal to begin with');
select pg_temp.check(set_streak_goal(7) -> 'goal' ->> 'days' = '7', 'a goal is set, and answered with the streak');
select pg_temp.check(set_streak_goal(14) -> 'goal' ->> 'days' = '14', 'it can be changed');
select pg_temp.check((select count(*) = 1 from streak_goals), 'changing it keeps one row');
select pg_temp.check(my_streak() -> 'goal' ->> 'reachedOn' is null, 'it isn''t reached yet');
select pg_temp.fails($$select set_streak_goal(0)$$, 'zero days is no goal');
select pg_temp.fails($$select set_streak_goal(null)$$, 'nothing is no goal');
select pg_temp.fails($$select set_streak_goal(5000)$$, 'a goal has a limit');
select pg_temp.fails($$insert into streak_goals (user_id, days) values ('00000000-0000-0000-0000-000000000141', 3)$$, 'only through the function');
select pg_temp.fails($$update streak_goals set reached_on = current_date$$, 'nobody marks their own goal reached');
select set_config('request.jwt.claims', json_build_object('sub', :noa, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :noa, true);
select pg_temp.check((select count(*) = 0 from streak_goals), 'someone else''s goal can''t be seen');
rollback;

begin;
set local role anon;
select pg_temp.fails($$select set_streak_goal(7)$$, 'signed out, there is no goal');
rollback;

-- ------------------------------------------------------------------ the cycle
begin;
select pg_temp.asleep(:mia, 6);
select pg_temp.study(:mia, 6, 5, 4, 3, 2, 1);
insert into public.streak_goals (user_id, days, set_at) values (:mia, 7, now() - interval '7 days');
select set_config('request.jwt.claims', json_build_object('sub', :mia, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :mia, true);
select pg_temp.check(my_streak() ->> 'streak' = '6' and my_streak() -> 'goal' ->> 'reachedOn' is null, 'six days don''t reach seven');
select pg_temp.fails($$select set_streak_goal(6)$$, 'a goal can''t be the streak they have');
rollback;

begin;
select pg_temp.asleep(:mia, 7);
select pg_temp.study(:mia, 7, 6, 5, 4, 3, 2, 1);
insert into public.streak_goals (user_id, days, set_at) values (:mia, 7, now() - interval '8 days');
select set_config('request.jwt.claims', json_build_object('sub', :mia, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :mia, true);
select pg_temp.check((my_streak() -> 'goal' ->> 'reachedOn')::date = (now() at time zone 'UTC')::date - 1, 'the seventh day reaches it');
select pg_temp.check(my_streak() ->> 'goalsReached' = '1', 'and it is counted');
select pg_temp.fails($$select set_streak_goal(7)$$, 'the next one has to be longer than the streak');
select pg_temp.check(set_streak_goal(14) -> 'goal' ->> 'days' = '14', 'the next goal is set');
select pg_temp.check(my_streak() -> 'goal' ->> 'reachedOn' is null, 'and starts out not reached');
select pg_temp.check((select count(*) = 2 from public.streak_goals where user_id = :mia), 'the reached goal is kept');
select pg_temp.check(set_streak_goal(30) ->> 'goalsReached' = '1', 'changing the next goal leaves the reached one alone');
rollback;

-- ------------------------------------------------------------------ reached while nobody looked, and lost again
begin;
select pg_temp.asleep(:noa, 14);
select pg_temp.study(:noa, 14, 13, 12);
insert into public.streak_goals (user_id, days, set_at) values (:noa, 3, now() - interval '15 days');
select set_config('request.jwt.claims', json_build_object('sub', :noa, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :noa, true);
select pg_temp.check(my_streak() ->> 'streak' = '0' and (my_streak() -> 'goal' ->> 'reachedOn')::date = (now() at time zone 'UTC')::date - 12,
                     'a goal reached before the streak ended still counts');
select pg_temp.check(set_streak_goal(3) -> 'goal' ->> 'reachedOn' is null, 'an old streak doesn''t reach a new goal');
rollback;

begin;
select pg_temp.asleep(:noa, 10);
select pg_temp.study(:noa, 10, 9);
insert into public.streak_goals (user_id, days, set_at) values (:noa, 7, now() - interval '11 days');
select set_config('request.jwt.claims', json_build_object('sub', :noa, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :noa, true);
select pg_temp.check(my_streak() ->> 'streak' = '0' and my_streak() -> 'goal' ->> 'days' = '7' and my_streak() -> 'goal' ->> 'reachedOn' is null,
                     'a streak that ends leaves the goal for the next one');
rollback;

-- ------------------------------------------------------------------ a covered day doesn't count towards it
begin;
select pg_temp.asleep(:noa, 3);
select pg_temp.study(:noa, 3, 1);
insert into public.streak_goals (user_id, days, set_at) values (:noa, 3, now() - interval '4 days');
select set_config('request.jwt.claims', json_build_object('sub', :noa, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', :noa, true);
select pg_temp.check(my_streak() ->> 'streak' = '2' and my_streak() -> 'goal' ->> 'reachedOn' is null, 'a freeze keeps the streak without adding to the goal');
rollback;

begin;
insert into public.streak_goals (user_id, days) values (:noa, 7);
delete from public.profiles where id = :noa;
select pg_temp.check((select count(*) = 0 from public.streak_goals where user_id = :noa), 'goals go with the account');
rollback;

\o
\echo 'streak goal checks passed'
