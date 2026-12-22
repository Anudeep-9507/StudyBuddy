-- StudyBuddy: revisions, daily planner, study sessions and daily targets.
--
-- The scheduling RPCs (complete_topic, uncomplete_topic, complete_revision)
-- belong to the study loop and are added in a later migration.

-- ---------------------------------------------------------------------------
-- revisions: one row per round of spaced revision for a topic or subtopic.
-- "Due", "overdue" and "upcoming" are derived from due_on against the
-- user's today; only completion is stored.
-- ---------------------------------------------------------------------------
create table public.revisions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid(),
  topic_id      uuid not null,
  round         smallint not null check (round >= 1),
  total_rounds  smallint not null check (total_rounds >= 1),
  due_on        date not null,
  completed_at  timestamptz,
  outcome       text check (outcome in ('got_it', 'shaky')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  unique (topic_id, round),
  check (round <= total_rounds),
  check (outcome is null or completed_at is not null),
  foreign key (topic_id, user_id)
    references public.topics (id, user_id) on delete cascade
);

-- The revision inbox: open rounds by due date.
create index revisions_open_due_idx on public.revisions (user_id, due_on)
  where completed_at is null;
create index revisions_user_completed_idx on public.revisions (user_id, completed_at)
  where completed_at is not null;

create trigger revisions_updated_at before update on public.revisions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- plan_items: the daily planner. Study blocks, to-dos and breaks share one
-- timeline. "now" and "next" are derived in the app from time and status.
-- A to-do without plan_date sits in the planner inbox; due_at makes it a
-- deadline.
-- ---------------------------------------------------------------------------
create table public.plan_items (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid(),
  kind              text not null default 'task'
                      check (kind in ('session', 'task', 'break')),
  title             text not null check (char_length(trim(title)) between 1 and 200),
  note              text check (char_length(note) <= 140),
  plan_date         date,
  start_time        time,
  duration_minutes  integer check (duration_minutes between 1 and 720),
  due_at            timestamptz,
  status            text not null default 'planned'
                      check (status in ('planned', 'done', 'skipped')),
  completed_at      timestamptz,
  subject_id        uuid,
  topic_id          uuid,
  position          integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, user_id),
  check (start_time is null or plan_date is not null),
  check ((status = 'done') = (completed_at is not null)),
  check (kind = 'task' or plan_date is not null),
  foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id),
  foreign key (topic_id, user_id)
    references public.topics (id, user_id) on delete set null (topic_id)
);

create index plan_items_user_date_idx on public.plan_items (user_id, plan_date, start_time);
create index plan_items_user_due_idx on public.plan_items (user_id, due_at)
  where due_at is not null and status = 'planned';
create index plan_items_subject_idx on public.plan_items (subject_id) where subject_id is not null;
create index plan_items_topic_idx on public.plan_items (topic_id) where topic_id is not null;

create trigger plan_items_updated_at before update on public.plan_items
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- study_sessions: focus time. A session is open while ended_at is null; at
-- most one open session per user. local_date is the user's calendar day
-- when the session started and drives daily totals and streaks.
-- segments holds the timer plan and progress, e.g.
--   [{"kind":"focus","minutes":25,"state":"done"},
--    {"kind":"break","minutes":5,"state":"current"}]
-- ---------------------------------------------------------------------------
create table public.study_sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid(),
  technique      text not null default 'pomodoro'
                   check (technique in ('stopwatch', 'pomodoro', 'custom')),
  segments       jsonb not null default '[]'::jsonb
                   check (jsonb_typeof(segments) = 'array'),
  subject_id     uuid,
  topic_id       uuid,
  plan_item_id   uuid,
  revision_id    uuid,
  started_at     timestamptz not null default now(),
  -- Set while the timer is paused; paused_ms holds completed pauses only.
  paused_at      timestamptz,
  paused_ms      bigint not null default 0 check (paused_ms >= 0),
  ended_at       timestamptz,
  focus_seconds  integer not null default 0 check (focus_seconds between 0 and 86400),
  local_date     date not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at),
  check (paused_at is null or ended_at is null),
  foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id),
  foreign key (topic_id, user_id)
    references public.topics (id, user_id) on delete set null (topic_id),
  foreign key (plan_item_id, user_id)
    references public.plan_items (id, user_id) on delete set null (plan_item_id),
  foreign key (revision_id, user_id)
    references public.revisions (id, user_id) on delete set null (revision_id)
);

create unique index study_sessions_one_open_idx on public.study_sessions (user_id)
  where ended_at is null;
create index study_sessions_user_day_idx on public.study_sessions (user_id, local_date);
create index study_sessions_subject_idx on public.study_sessions (subject_id) where subject_id is not null;
create index study_sessions_topic_idx on public.study_sessions (topic_id) where topic_id is not null;
create index study_sessions_plan_item_idx on public.study_sessions (plan_item_id) where plan_item_id is not null;
create index study_sessions_revision_idx on public.study_sessions (revision_id) where revision_id is not null;

create or replace function private.set_session_local_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.local_date := (new.started_at at time zone coalesce(
    (select p.timezone from public.profiles p where p.id = new.user_id), 'UTC'))::date;
  return new;
end;
$$;

create trigger study_sessions_local_date
  before insert or update of started_at on public.study_sessions
  for each row execute function private.set_session_local_date();

create trigger study_sessions_updated_at before update on public.study_sessions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- daily_targets: a goal for one day that differs from the profile default.
-- ---------------------------------------------------------------------------
create table public.daily_targets (
  user_id       uuid not null default auth.uid()
                  references public.profiles (id) on delete cascade,
  day           date not null,
  goal_minutes  integer not null check (goal_minutes between 0 and 1440),
  primary key (user_id, day)
);

-- Focus minutes and goal per day, for the commitment line, streaks and
-- weekly summaries. Days without sessions don't appear.
create view public.daily_progress
with (security_invoker = true) as
select
  s.user_id,
  s.local_date                                   as day,
  (sum(s.focus_seconds) / 60)::integer           as focus_minutes,
  count(*)::integer                              as sessions,
  coalesce(dt.goal_minutes, p.daily_goal_minutes) as goal_minutes
from public.study_sessions s
join public.profiles p on p.id = s.user_id
left join public.daily_targets dt on dt.user_id = s.user_id and dt.day = s.local_date
group by s.user_id, s.local_date, dt.goal_minutes, p.daily_goal_minutes;

-- Owner-only access.
alter table public.revisions      enable row level security;
alter table public.plan_items     enable row level security;
alter table public.study_sessions enable row level security;
alter table public.daily_targets  enable row level security;

create policy "Revisions: owner" on public.revisions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Plan items: owner" on public.plan_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Study sessions: owner" on public.study_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Daily targets: owner" on public.daily_targets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.revisions, public.plan_items, public.study_sessions,
  public.daily_targets, public.daily_progress from anon;
