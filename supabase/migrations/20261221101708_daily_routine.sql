-- StudyBuddy: repeat a day's schedule (Anudeep, 2026-12-21).
--
-- From Today's schedule a student can repeat a day's blocks
--   * once, on the next day: copy_plan_day(from, to, replace), or
--   * every day: set_routine(from, today) saves the day's blocks as their
--     daily routine. fill_routine(today, through) lays the routine onto each
--     day from tomorrow on, once per day, when Today loads. A day the student
--     already planned something for is left as they planned it, and blocks
--     they delete from a filled day don't come back.
-- Changing or stopping the routine takes its untouched blocks off the days
-- after today; done and skipped ones stay, and so does today.

alter table public.plan_items
  add column from_routine boolean not null default false;

comment on column public.plan_items.from_routine is
  'Laid down by the daily routine (fill_routine) rather than planned by hand.';

-- ---------------------------------------------------------------------------
-- routines: one per student. blocks holds the day's shape:
--   [{"kind":"session","title":"Maths","note":null,"start_time":"09:00",
--     "duration_minutes":50,"subject_id":"…","topic_id":null,"position":1}]
-- starts_on is the first day it repeats on; filled_through the last day it
-- has been laid onto.
-- ---------------------------------------------------------------------------
create table public.routines (
  user_id         uuid primary key default auth.uid()
                    references public.profiles (id) on delete cascade,
  blocks          jsonb not null
                    check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) between 1 and 60),
  starts_on       date not null,
  filled_through  date not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (filled_through >= starts_on - 1)
);

create trigger routines_updated_at before update on public.routines
  for each row execute function private.set_updated_at();

alter table public.routines enable row level security;

create policy "Routines: owner reads" on public.routines for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Routines: owner writes" on public.routines for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Routines: owner updates" on public.routines for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Routines: owner deletes" on public.routines for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.routines from anon;
grant select, insert, update, delete on public.routines to authenticated;
grant all on public.routines to service_role;

-- ---------------------------------------------------------------------------
-- copy_plan_day: puts a copy of every block of p_from on p_to, as planned.
-- p_replace first clears p_to's planned blocks (done and skipped stay);
-- otherwise the copies go after what p_to already has. Returns the number
-- of blocks copied.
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
    (user_id, kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, position)
  select v_uid, kind, title, note, p_to, start_time, duration_minutes, subject_id, topic_id,
         v_base + row_number() over (order by start_time nulls last, position, created_at)
  from public.plan_items
  where user_id = v_uid and plan_date = p_from;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- private.routine_day: lays the routine's blocks onto one day.
-- ---------------------------------------------------------------------------
create or replace function private.routine_day(p_uid uuid, p_blocks jsonb, p_day date)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.plan_items
    (user_id, kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, position, from_routine)
  select p_uid, b.kind, b.title, b.note, p_day, b.start_time, b.duration_minutes,
         -- A subject or topic deleted since the routine was saved is dropped, not an error.
         (select s.id from public.subjects s where s.id = b.subject_id and s.user_id = p_uid),
         (select t.id from public.topics t where t.id = b.topic_id and t.user_id = p_uid),
         b.position, true
  from jsonb_to_recordset(p_blocks) as b(
    kind text, title text, note text, start_time time, duration_minutes integer,
    subject_id uuid, topic_id uuid, position integer);
$$;

-- ---------------------------------------------------------------------------
-- fill_routine: lays the routine onto every day up to p_through that it
-- hasn't reached yet and that has nothing planned. Called as Today loads.
-- Returns {active, starts_on, blocks, from_day} or {active: false}.
-- ---------------------------------------------------------------------------
create or replace function public.fill_routine(p_today date, p_through date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_r   public.routines%rowtype;
  v_day date;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select * into v_r from public.routines where user_id = v_uid for update;
  if not found then
    return jsonb_build_object('active', false);
  end if;

  if p_through > v_r.filled_through and p_through <= p_today + 31 then
    v_day := greatest(v_r.filled_through + 1, v_r.starts_on, p_today);
    while v_day <= p_through loop
      if not exists (select 1 from public.plan_items where user_id = v_uid and plan_date = v_day) then
        perform private.routine_day(v_uid, v_r.blocks, v_day);
      end if;
      v_day := v_day + 1;
    end loop;
    update public.routines set filled_through = p_through where user_id = v_uid;
  end if;

  return jsonb_build_object(
    'active', true,
    'starts_on', v_r.starts_on,
    'blocks', jsonb_array_length(v_r.blocks));
end;
$$;

-- ---------------------------------------------------------------------------
-- set_routine: the blocks of p_from become the daily routine, from the day
-- after p_today. Untouched routine blocks after today are taken off first,
-- so the new routine replaces the old one there. Returns the block count.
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
           'position', rn)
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

-- ---------------------------------------------------------------------------
-- stop_routine: stops repeating. Untouched routine blocks after today go.
-- ---------------------------------------------------------------------------
create or replace function public.stop_routine(p_today date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.plan_items
  where user_id = v_uid and from_routine and status = 'planned' and plan_date > p_today;
  delete from public.routines where user_id = v_uid;
end;
$$;

revoke execute on function public.copy_plan_day(date, date, boolean) from public, anon;
revoke execute on function public.fill_routine(date, date) from public, anon;
revoke execute on function public.set_routine(date, date) from public, anon;
revoke execute on function public.stop_routine(date) from public, anon;
revoke execute on function private.routine_day(uuid, jsonb, date) from public, anon;
grant execute on function public.copy_plan_day(date, date, boolean) to authenticated;
grant execute on function public.fill_routine(date, date) to authenticated;
grant execute on function public.set_routine(date, date) to authenticated;
grant execute on function public.stop_routine(date) to authenticated;
grant execute on function private.routine_day(uuid, jsonb, date) to authenticated;
