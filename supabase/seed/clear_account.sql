-- StudyBuddy: empty one account, as if the student had just signed up.
--
-- PERMANENT. Deletes the account's syllabus, revisions, plan, focus sessions, day goals, streak and freezes, friendships, groups and
-- shared status. Keeps the login and the profile (name, time zone, daily goal, revision ladder, theme).
--
-- To use it: put the account's email on the first line, then run the whole file as the database owner
-- (Supabase SQL editor, or psql). Nothing changes if the email doesn't match an account.

select set_config('studybuddy.email', 'you@example.com', false);

do $$
declare
  v_email text := lower(trim(current_setting('studybuddy.email')));
  v_user  uuid;
begin
  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is null then
    raise exception 'No account for %. Set the email on the first line.', v_email;
  end if;

  delete from public.study_sessions where user_id = v_user;
  delete from public.study_spans    where user_id = v_user;
  delete from public.study_days     where user_id = v_user;
  delete from public.user_streaks   where user_id = v_user; -- starts again with one freeze
  delete from public.plan_items     where user_id = v_user;
  delete from public.daily_targets  where user_id = v_user;
  delete from public.subjects       where user_id = v_user; -- chapters, topics and revisions go with them
  delete from public.shared_status  where user_id = v_user;
  delete from public.friendships    where v_user in (requester_id, addressee_id);
  delete from public.study_groups   where owner_id = v_user;
  delete from public.group_members  where user_id = v_user;
end $$;
