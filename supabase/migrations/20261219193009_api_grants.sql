-- StudyBuddy: table privileges for the Data API roles.
--
-- Newer Supabase projects no longer grant table privileges to anon and
-- authenticated automatically, so every table was unreadable from the app
-- (the profile lookup failed and signed-in pages bounced between /today and
-- /sign-in). Grant them explicitly. RLS still decides which rows each user
-- can see; these grants only decide which operations reach RLS at all.
-- They mirror what the earlier migrations allowed: profiles can't be
-- inserted or deleted by users, friendships only change status, group
-- memberships go through join_group(), and views are read-only.
-- anon gets nothing.

grant select, update on public.profiles to authenticated;

grant select, insert, update, delete on
  public.subjects, public.chapters, public.topics,
  public.revisions, public.plan_items, public.study_sessions, public.daily_targets,
  public.study_groups, public.shared_status
to authenticated;

grant select, insert, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant select, delete on public.group_members to authenticated;

grant select on public.chapter_coverage, public.subject_coverage, public.daily_progress to authenticated;

grant all on all tables in schema public to service_role;
