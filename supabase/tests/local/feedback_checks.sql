-- Feedback is stored without its sender (migration feedback). Rolled back at the end.
\set ON_ERROR_STOP on
begin;
create function pg_temp.check(p_ok boolean, p_what text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'FAILED: %', p_what; end if; raise notice 'ok: %', p_what; end; $$;
create function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'ok: % (%)', p_what, sqlerrm; return; end;
  raise exception 'FAILED: %', p_what;
end; $$;
delete from public.feedback;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000981', 'feedback@test.dev');

select pg_temp.check((select array_agg(column_name::text order by column_name) from information_schema.columns
  where table_schema = 'public' and table_name = 'feedback') = array['comment', 'done', 'id', 'kind', 'place', 'sent_on', 'shared_by'],
  'nothing but the feedback, its day, the choice to share and whether an admin is done with it is kept');
select pg_temp.check((select data_type = 'date' from information_schema.columns
  where table_schema = 'public' and table_name = 'feedback' and column_name = 'sent_on'), 'the day, not the time');

set local role anon;
select pg_temp.refused($q$select public.send_feedback('idea', 'today', 'hi')$q$, 'signed out can''t send');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000981","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000981', true);
set local role authenticated;
select public.send_feedback('idea', 'today', '  More colours  ');
select public.send_feedback('praise', 'app', '   ');
select public.send_feedback('problem', 'rooms');
select pg_temp.refused($q$select public.send_feedback('spam', 'today')$q$, 'an unknown kind is refused');
select pg_temp.refused($q$select public.send_feedback('idea', 'elsewhere')$q$, 'an unknown place is refused');
select pg_temp.refused($q$select public.send_feedback('idea', 'today', repeat('x', 1001))$q$, 'a comment that is too long is refused');
select pg_temp.refused('select * from public.feedback', 'students can''t read feedback');
select pg_temp.refused($q$insert into public.feedback (kind, place) values ('idea', 'today')$q$, 'or write around the function');
select pg_temp.refused('select * from public.feedback_inbox', 'or the owner''s view');
reset role;
select pg_temp.check((select count(shared_by) = 0 from public.feedback), 'nobody is stored without the tick');
select pg_temp.check((select count(*) = 3 and count(comment) = 1 and max(comment) = 'More colours' from public.feedback), 'sent, trimmed, comment optional');

set local role authenticated;
select public.send_feedback('idea', 'app', 'Write to me', true);
reset role;
select pg_temp.check((select array_agg(comment || ' ' || email) = array['Write to me feedback@test.dev'] and count(name) = 1 from public.feedback_inbox where email is not null),
  'the tick shares name and email, for that feedback only');
insert into public.feedback (kind, place) select 'other', 'app' from generate_series(1, 496);
set local role authenticated;
select pg_temp.refused($q$select public.send_feedback('idea', 'today')$q$, 'the daily limit holds');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-000000000981';
select pg_temp.check((select count(*) = 500 from public.feedback), 'it stays when an account goes');
select pg_temp.check((select count(shared_by) = 0 from public.feedback), 'and no longer says who sent it');
rollback;
