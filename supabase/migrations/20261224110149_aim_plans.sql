-- StudyBuddy: exam_plans holds whatever the student is working towards, not only exams (Anudeep, 2026-12-24).
--
-- The welcome questions ask what someone is working towards: an exam, school, a skill, a work project, a habit or
-- something else, with a few words and an optional date. Today tailors itself to that, so it needs one place to read
-- it from. exam_plans already has the shape (name, date, the day it started), so it gains `kind`:
--   * kind 'exam' keeps the old rules: an exam has a name, a date and a start, all three or none;
--   * every other kind has a name and a start, and a date only when there is one.
-- No row still means "not asked yet"; a row without a name means "nothing to count down to".
-- The aim used to be kept in the account's metadata; any found there is moved here once.

alter table public.exam_plans
  add column kind text not null default 'exam'
    check (kind in ('exam', 'school', 'skill', 'work', 'habit', 'other'));

comment on column public.exam_plans.kind is
  'What the student is working towards. Only exam needs a date; the others may have none.';

alter table public.exam_plans drop constraint exam_plans_check;
alter table public.exam_plans
  add constraint exam_plans_parts check (
    (name is null and exam_date is null and starts_on is null)
    or (name is not null and starts_on is not null and (kind <> 'exam' or exam_date is not null))
  );

-- Aims kept in account metadata before this table knew about them.
insert into public.exam_plans (user_id, kind, name, exam_date, starts_on)
select u.id,
       u.raw_user_meta_data #>> '{aim,kind}',
       nullif(left(trim(u.raw_user_meta_data #>> '{aim,target}'), 60), ''),
       case when nullif(trim(u.raw_user_meta_data #>> '{aim,target}'), '') is not null
                 and (u.raw_user_meta_data #>> '{aim,by}') ~ '^\d{4}-\d{2}-\d{2}$'
            then greatest((u.raw_user_meta_data #>> '{aim,by}')::date,
                          (coalesce(p.onboarded_at, u.created_at) at time zone coalesce(p.timezone, 'UTC'))::date) end,
       case when nullif(trim(u.raw_user_meta_data #>> '{aim,target}'), '') is not null
            then (coalesce(p.onboarded_at, u.created_at) at time zone coalesce(p.timezone, 'UTC'))::date end
from auth.users u
join public.profiles p on p.id = u.id
where u.raw_user_meta_data #>> '{aim,kind}' in ('school', 'skill', 'work', 'habit', 'other')
on conflict (user_id) do update
  set kind = excluded.kind, name = excluded.name, exam_date = excluded.exam_date, starts_on = excluded.starts_on
  where public.exam_plans.name is null;
