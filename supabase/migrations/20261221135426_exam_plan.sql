-- StudyBuddy: the exam a student is preparing for (Anudeep, 2026-12-21).
--
-- Today asks "Are you preparing for an exam?" and counts down to its date.
-- One row per student, private to them (profiles can be read by friends, so
-- it doesn't live there):
--   * no row: not asked yet, so Today asks;
--   * a row without an exam: they said "Not now", so Today stays quiet;
--   * a row with one: name, date, and the day the countdown bar starts from.

create table public.exam_plans (
  user_id     uuid primary key default auth.uid()
                references public.profiles (id) on delete cascade,
  name        text check (char_length(trim(name)) between 1 and 60),
  exam_date   date,
  starts_on   date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (num_nonnulls(name, exam_date, starts_on) in (0, 3)),
  check (starts_on <= exam_date)
);

create trigger exam_plans_updated_at before update on public.exam_plans
  for each row execute function private.set_updated_at();

alter table public.exam_plans enable row level security;

create policy "Exam plans: owner reads" on public.exam_plans for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Exam plans: owner writes" on public.exam_plans for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Exam plans: owner updates" on public.exam_plans for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Exam plans: owner deletes" on public.exam_plans for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.exam_plans from anon;
grant select, insert, update, delete on public.exam_plans to authenticated;
grant all on public.exam_plans to service_role;
