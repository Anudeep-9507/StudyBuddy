-- StudyBuddy: the test tracker (Anudeep, 2026-12-22).
--
-- Today asks "Do you take any tests?". Only a yes shows the test tracker.
-- test_settings, one row per student:
--   * no row: not asked yet, so Today asks;
--   * takes_tests: whether the test tracker shows. Tests are kept on a no.
-- tests: one row per test, with its marks once they are known.
-- Both are private to the student.

create table public.test_settings (
  user_id      uuid primary key default auth.uid()
                 references public.profiles (id) on delete cascade,
  takes_tests  boolean not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.tests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references public.profiles (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 80),
  subject_id  uuid,
  test_date   date not null,
  taken       boolean not null default false,
  -- Can be below zero: some exams take marks off for wrong answers.
  score       numeric(7, 2),
  max_score   numeric(7, 2) check (max_score > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (num_nonnulls(score, max_score) in (0, 2)),
  check (score <= max_score),
  check (taken or score is null),
  foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id)
);

create index tests_user_date_idx on public.tests (user_id, test_date);
create index tests_subject_idx on public.tests (subject_id) where subject_id is not null;

create trigger test_settings_updated_at before update on public.test_settings
  for each row execute function private.set_updated_at();
create trigger tests_updated_at before update on public.tests
  for each row execute function private.set_updated_at();

alter table public.test_settings enable row level security;
alter table public.tests enable row level security;

create policy "Test settings: owner reads" on public.test_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Test settings: owner writes" on public.test_settings for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Test settings: owner updates" on public.test_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Test settings: owner deletes" on public.test_settings for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Tests: owner reads" on public.tests for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Tests: owner writes" on public.tests for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Tests: owner updates" on public.tests for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Tests: owner deletes" on public.tests for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.test_settings, public.tests from anon;
grant select, insert, update, delete on public.test_settings, public.tests to authenticated;
grant all on public.test_settings, public.tests to service_role;
