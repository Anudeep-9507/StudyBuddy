-- StudyBuddy: activity_log, the history of changes to a day's schedule and focus timer.
--
-- One row per change the student makes: a block added, edited, moved, reordered or deleted, and the timer
-- started, paused for a break, resumed, extended, restarted or finished. Today's schedule shows a day's rows
-- as its history. `day` is the local day the change is about (a block's plan date, or the day the timer ran).
-- Rows are written by the app's server actions as the student, so RLS keeps them owner-only. They are never
-- edited; a student can clear their own history by deleting rows.

create table public.activity_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references public.profiles (id) on delete cascade,
  day         date not null,
  kind        text not null check (kind in (
                'block_added', 'block_edited', 'block_moved', 'block_reordered', 'block_deleted',
                'block_done', 'block_skipped',
                'timer_started', 'timer_break', 'timer_resumed', 'timer_extended', 'timer_restarted',
                'timer_break_set', 'timer_focus_changed', 'timer_finished',
                'goal_changed')),
  title       text not null check (char_length(title) between 1 and 300),
  detail      text check (char_length(detail) <= 300),
  created_at  timestamptz not null default now()
);

create index activity_log_user_day_idx on public.activity_log (user_id, day, created_at desc);

alter table public.activity_log enable row level security;

create policy "Activity log: owner reads" on public.activity_log for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Activity log: owner writes" on public.activity_log for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Activity log: owner clears" on public.activity_log for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.activity_log from anon;
grant select, insert, delete on public.activity_log to authenticated;
grant all on public.activity_log to service_role;
