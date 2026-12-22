-- StudyBuddy: mandatory study blocks (Anudeep, 2026-12-21).
--
-- A student can tick "Mandatory" on a block. A day then counts towards the
-- streak only when its goal is met and every mandatory block of that day is
-- done; a skipped one is not done.
--
-- 1. plan_items.mandatory: off unless the student ticks it, so existing
--    blocks and past streaks don't change.
-- 2. daily_progress gains mandatory_left: the day's mandatory blocks that are
--    not done. The app works out the streak from it.
-- 3. copy_plan_day and the daily routine carry the tick along.

alter table public.plan_items
  add column mandatory boolean not null default false;

comment on column public.plan_items.mandatory is
  'The day counts towards the streak only if this block is done.';

create or replace view public.daily_progress
with (security_invoker = true) as
select
  s.user_id,
  s.local_date                                   as day,
  (sum(s.focus_seconds) / 60)::integer           as focus_minutes,
  count(*)::integer                              as sessions,
  coalesce(dt.goal_minutes, p.daily_goal_minutes) as goal_minutes,
  (select count(*)
   from public.plan_items b
   where b.user_id = s.user_id and b.plan_date = s.local_date
     and b.mandatory and b.status <> 'done')::integer as mandatory_left
from public.study_sessions s
join public.profiles p on p.id = s.user_id
left join public.daily_targets dt on dt.user_id = s.user_id and dt.day = s.local_date
group by s.user_id, s.local_date, dt.goal_minutes, p.daily_goal_minutes;

-- ---------------------------------------------------------------------------
-- copy_plan_day: as before, and copies stay mandatory.
-- ---------------------------------------------------------------------------
create or replace function public.copy_plan_day(p_from date, p_to date, p_replace boolean default false)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_base  integer;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'pick two different days' using errcode = '22023';
  end if;

  if p_replace then
    delete from public.plan_items
    where user_id = v_uid and plan_date = p_to and status = 'planned';
  end if;

  select coalesce(max(position), 0) into v_base
  from public.plan_items
  where user_id = v_uid and plan_date = p_to;

  insert into public.plan_items
    (user_id, kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, mandatory, position)
  select v_uid, kind, title, note, p_to, start_time, duration_minutes, subject_id, topic_id, mandatory,
         v_base + row_number() over (order by start_time nulls last, position, created_at)
  from public.plan_items
  where user_id = v_uid and plan_date = p_from;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- private.routine_day: as before, with the tick. Routines saved before this
-- migration have no "mandatory" key and lay down ordinary blocks.
-- ---------------------------------------------------------------------------
create or replace function private.routine_day(p_uid uuid, p_blocks jsonb, p_day date)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.plan_items
    (user_id, kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, mandatory, position, from_routine)
  select p_uid, b.kind, b.title, b.note, p_day, b.start_time, b.duration_minutes,
         -- A subject or topic deleted since the routine was saved is dropped, not an error.
         (select s.id from public.subjects s where s.id = b.subject_id and s.user_id = p_uid),
         (select t.id from public.topics t where t.id = b.topic_id and t.user_id = p_uid),
         coalesce(b.mandatory, false), b.position, true
  from jsonb_to_recordset(p_blocks) as b(
    kind text, title text, note text, start_time time, duration_minutes integer,
    subject_id uuid, topic_id uuid, mandatory boolean, position integer);
$$;

-- ---------------------------------------------------------------------------
-- set_routine: as before, and saves the tick with each block.
-- ---------------------------------------------------------------------------
create or replace function public.set_routine(p_from date, p_today date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_blocks jsonb;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select jsonb_agg(jsonb_build_object(
           'kind', kind, 'title', title, 'note', note, 'start_time', start_time,
           'duration_minutes', duration_minutes, 'subject_id', subject_id, 'topic_id', topic_id,
           'mandatory', mandatory, 'position', rn)
         order by rn)
  into v_blocks
  from (
    select *, row_number() over (order by start_time nulls last, position, created_at) as rn
    from public.plan_items
    where user_id = v_uid and plan_date = p_from
  ) p;

  if v_blocks is null then
    raise exception 'that day has no blocks to repeat' using errcode = '22023';
  end if;

  delete from public.plan_items
  where user_id = v_uid and from_routine and status = 'planned' and plan_date > p_today;

  insert into public.routines (user_id, blocks, starts_on, filled_through)
  values (v_uid, v_blocks, p_today + 1, p_today)
  on conflict (user_id) do update
    set blocks = excluded.blocks, starts_on = excluded.starts_on, filled_through = excluded.filled_through;

  return jsonb_array_length(v_blocks);
end;
$$;
