-- StudyBuddy: revisions are added from the Revision screen, on a schedule
-- the student picks per subject (Anudeep, 2026-12-21).
--
-- 1. subjects.revision_ladder: the subject's revision schedule, as day
--    offsets from the day a topic is added to revision ("Day 1, 3, 7, 14,
--    30"). Null until the student picks one, which they do the first time
--    they add a topic of that subject to revision. Subjects that already
--    have revisions take the student's current ladder, so nobody is asked
--    again for them.
-- 2. complete_topic only marks a topic studied. It no longer schedules
--    revisions, and uncomplete_topic no longer removes them: revision rounds
--    belong to the Revision screen.
-- 3. set_revision_schedule(subject, ladder): saves a subject's schedule.
-- 4. add_to_revision(topics): schedules rounds for the chosen topics from
--    their subject's schedule, starting today.
-- 5. uncomplete_revision reads the gap from the subject's schedule.

alter table public.subjects
  add column revision_ladder integer[]
  check (
    revision_ladder is null
    or (cardinality(revision_ladder) between 1 and 10
        and array_position(revision_ladder, null) is null
        and 1 <= all (revision_ladder)
        and 365 >= all (revision_ladder))
  );

comment on column public.subjects.revision_ladder is
  'Revision schedule: days after a topic is added to revision for each round. Null until the student picks one.';

update public.subjects s
set revision_ladder = coalesce(p.revision_ladder, '{1,3,7,14,30}')
from public.profiles p
where p.id = s.user_id
  and exists (
    select 1
    from public.revisions r
    join public.topics t on t.id = r.topic_id
    join public.chapters c on c.id = t.chapter_id
    where c.subject_id = s.id
  );

-- ---------------------------------------------------------------------------
-- complete_topic: mark a topic or subtopic studied. Revisions are added from
-- the Revision screen, so none are scheduled here. Idempotent.
-- Returns {topic_id, already_studied, rounds, first_due_on} as before, so
-- callers can still say when the next revision is, if the topic has one.
-- ---------------------------------------------------------------------------
create or replace function public.complete_topic(p_topic_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_topic   public.topics%rowtype;
  v_already boolean;
  v_rounds  integer;
  v_first   date;
begin
  if v_uid is null then
    raise exception 'Sign in to mark topics done.' using errcode = '42501';
  end if;

  select * into v_topic from public.topics
  where id = p_topic_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'That topic no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;

  v_already := v_topic.status not in ('not_started', 'in_progress');
  if not v_already then
    update public.topics
    set status = case
          when exists (select 1 from public.revisions
                       where topic_id = p_topic_id and completed_at is not null)
          then 'revised' else 'studied' end,
        studied_at = now()
    where id = p_topic_id;
  end if;

  select count(*)::integer, min(due_on) filter (where completed_at is null)
    into v_rounds, v_first
  from public.revisions where topic_id = p_topic_id;

  return jsonb_build_object(
    'topic_id', p_topic_id, 'already_studied', v_already,
    'rounds', v_rounds, 'first_due_on', v_first);
end;
$$;

-- ---------------------------------------------------------------------------
-- uncomplete_topic: undo "mark done". The topic goes back to not started.
-- Its revision rounds stay: they are managed on the Revision screen.
-- ---------------------------------------------------------------------------
create or replace function public.uncomplete_topic(p_topic_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in to change topics.' using errcode = '42501';
  end if;

  update public.topics
  set status = 'not_started', studied_at = null
  where id = p_topic_id and user_id = v_uid;
  if not found then
    raise exception 'That topic no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_revision_schedule: save a subject's revision schedule. Days must be
-- whole numbers from 1 to 365, in increasing order, at most 10 of them.
-- Topics already in revision keep the rounds they have.
-- ---------------------------------------------------------------------------
create or replace function public.set_revision_schedule(p_subject_id uuid, p_ladder integer[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  i     integer;
begin
  if v_uid is null then
    raise exception 'Sign in to set a revision schedule.' using errcode = '42501';
  end if;
  if p_ladder is null or cardinality(p_ladder) = 0 then
    raise exception 'Add at least one revision day.' using errcode = '22023';
  end if;
  if cardinality(p_ladder) > 10 then
    raise exception 'Keep it to 10 revision days or fewer.' using errcode = '22023';
  end if;
  for i in 1 .. cardinality(p_ladder) loop
    if p_ladder[i] is null or p_ladder[i] < 1 or p_ladder[i] > 365 then
      raise exception 'Revision days go from Day 1 to Day 365.' using errcode = '22023';
    end if;
    if i > 1 and p_ladder[i] <= p_ladder[i - 1] then
      raise exception 'Each revision day must come after the one before it.' using errcode = '22023';
    end if;
  end loop;

  update public.subjects
  set revision_ladder = p_ladder
  where id = p_subject_id and user_id = v_uid;
  if not found then
    raise exception 'That subject no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- add_to_revision: schedule revision rounds for topics, from each topic's
-- subject schedule, counted from the student's today. A topic that is not
-- studied yet becomes studied (it is being revised, so it was learned).
-- Topics already in revision are skipped.
-- Returns {added, first_due_on}.
-- ---------------------------------------------------------------------------
create or replace function public.add_to_revision(p_topic_ids uuid[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date;
  v_added  integer := 0;
  v_first  date;
  r        record;
begin
  if v_uid is null then
    raise exception 'Sign in to add revisions.' using errcode = '42501';
  end if;
  if p_topic_ids is null or cardinality(p_topic_ids) = 0 then
    raise exception 'Pick at least one topic to revise.' using errcode = '22023';
  end if;

  v_today := private.user_today(v_uid);

  for r in
    select t.id, t.status, s.name as subject_name, s.revision_ladder as ladder
    from public.topics t
    join public.chapters c on c.id = t.chapter_id
    join public.subjects s on s.id = c.subject_id
    where t.id = any (p_topic_ids) and t.user_id = v_uid
    order by t.id
    for update of t
  loop
    if r.ladder is null then
      raise exception 'Choose a revision schedule for % first.', r.subject_name
        using errcode = '22023';
    end if;
    continue when exists (select 1 from public.revisions where topic_id = r.id);

    insert into public.revisions (user_id, topic_id, round, total_rounds, due_on)
    select v_uid, r.id, l.n, cardinality(r.ladder), v_today + l.offset_days
    from unnest(r.ladder) with ordinality as l(offset_days, n);

    if r.status in ('not_started', 'in_progress') then
      update public.topics set status = 'studied', studied_at = now() where id = r.id;
    end if;

    v_added := v_added + 1;
    v_first := least(coalesce(v_first, v_today + r.ladder[1]), v_today + r.ladder[1]);
  end loop;

  if v_added = 0 and not exists (
    select 1 from public.topics where id = any (p_topic_ids) and user_id = v_uid
  ) then
    raise exception 'Those topics no longer exist. Refresh and try again.'
      using errcode = 'P0002';
  end if;

  return jsonb_build_object('added', v_added, 'first_due_on', v_first);
end;
$$;

-- ---------------------------------------------------------------------------
-- uncomplete_revision: as before, but the gap to the next round comes from
-- the topic's subject schedule rather than the profile's ladder.
-- ---------------------------------------------------------------------------
create or replace function public.uncomplete_revision(p_revision_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_rev    public.revisions%rowtype;
  v_next   public.revisions%rowtype;
  v_ladder integer[];
  v_gap    integer;
  v_shift  integer;
  v_later  smallint;
begin
  if v_uid is null then
    raise exception 'Sign in to change revisions.' using errcode = '42501';
  end if;

  select * into v_rev from public.revisions
  where id = p_revision_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'That revision no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;

  perform 1 from public.revisions
  where topic_id = v_rev.topic_id
  for update;

  if v_rev.completed_at is not null then
    select max(round) into v_later from public.revisions
    where topic_id = v_rev.topic_id and completed_at is not null and round > v_rev.round;
    if v_later is not null then
      raise exception 'Un-tick round % of this topic first.', v_later
        using errcode = '23514';
    end if;

    update public.revisions
    set completed_at = null, outcome = null
    where id = p_revision_id
    returning * into v_rev;

    select * into v_next from public.revisions
    where topic_id = v_rev.topic_id and round = v_rev.round + 1;

    if found then
      select s.revision_ladder into v_ladder
      from public.topics t
      join public.chapters c on c.id = t.chapter_id
      join public.subjects s on s.id = c.subject_id
      where t.id = v_rev.topic_id;
      v_gap := case
        when cardinality(v_ladder) = v_rev.total_rounds
          then greatest(v_ladder[v_rev.round + 1] - v_ladder[v_rev.round], 1)
        else greatest(v_next.due_on - v_rev.due_on, 1)
      end;
      v_shift := (v_rev.due_on + v_gap) - v_next.due_on;
      if v_shift <> 0 then
        update public.revisions
        set due_on = due_on + v_shift
        where topic_id = v_rev.topic_id
          and round > v_rev.round
          and completed_at is null;
      end if;
    end if;

    if not exists (
      select 1 from public.revisions
      where topic_id = v_rev.topic_id and completed_at is not null
    ) then
      update public.topics
      set status = 'studied'
      where id = v_rev.topic_id and status = 'revised';
    end if;
  end if;

  select * into v_next from public.revisions
  where topic_id = v_rev.topic_id and completed_at is null
  order by round
  limit 1;

  return jsonb_build_object(
    'revision_id', v_rev.id,
    'topic_id', v_rev.topic_id,
    'round', v_rev.round,
    'next_due_on', v_next.due_on);
end;
$$;

revoke execute on function public.set_revision_schedule(uuid, integer[]) from public, anon;
revoke execute on function public.add_to_revision(uuid[]) from public, anon;
grant execute on function public.set_revision_schedule(uuid, integer[]) to authenticated;
grant execute on function public.add_to_revision(uuid[]) to authenticated;
