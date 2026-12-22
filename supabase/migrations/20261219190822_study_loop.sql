-- StudyBuddy: the study loop's scheduling functions.
--
-- Marking a topic done schedules its revision rounds from the user's
-- revision ladder. Completing a round re-dates the later open rounds from
-- the day it was actually revised, so revising late (or early) keeps the
-- ladder's gaps instead of bunching rounds together.
--
-- All three run with the caller's rights (security invoker), so RLS
-- applies to every row they read or write. "Today" is the user's local
-- date from profiles.timezone.

-- ---------------------------------------------------------------------------
-- complete_topic: mark a topic or subtopic studied and schedule its rounds.
-- Idempotent: calling it on a topic that is already studied changes
-- nothing and reports the existing schedule.
-- Returns {topic_id, already_studied, rounds, first_due_on}.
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
  v_ladder  integer[];
  v_today   date;
  v_rounds  integer;
  v_done    integer;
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

  if v_topic.status <> 'not_started' then
    select count(*)::integer, min(due_on) filter (where completed_at is null)
      into v_rounds, v_first
    from public.revisions where topic_id = p_topic_id;
    return jsonb_build_object(
      'topic_id', p_topic_id, 'already_studied', true,
      'rounds', v_rounds, 'first_due_on', v_first);
  end if;

  select p.revision_ladder into v_ladder from public.profiles p where p.id = v_uid;
  v_ladder := coalesce(v_ladder, '{1,3,7,14,30}');
  v_rounds := cardinality(v_ladder);
  v_today  := private.user_today(v_uid);

  -- Rounds already revised (kept when a topic was un-marked) stay as history; the
  -- schedule picks up after the last one, keeping the ladder's gaps from today.
  select coalesce(max(round), 0) into v_done
  from public.revisions
  where topic_id = p_topic_id and completed_at is not null;

  update public.topics
  set status = case when v_done > 0 then 'revised' else 'studied' end,
      studied_at = now()
  where id = p_topic_id;

  delete from public.revisions where topic_id = p_topic_id and completed_at is null;

  insert into public.revisions (user_id, topic_id, round, total_rounds, due_on)
  select v_uid, p_topic_id, r.n, v_rounds,
         v_today + r.offset_days - coalesce(v_ladder[v_done], 0)
  from unnest(v_ladder) with ordinality as r(offset_days, n)
  where r.n > v_done;

  select min(due_on) into v_first
  from public.revisions where topic_id = p_topic_id and completed_at is null;
  return jsonb_build_object(
    'topic_id', p_topic_id, 'already_studied', false,
    'rounds', v_rounds, 'first_due_on', v_first);
end;
$$;

-- ---------------------------------------------------------------------------
-- uncomplete_topic: undo "mark done". The topic goes back to not started
-- and its open revision rounds are removed. Rounds already revised are kept
-- as history, and marking the topic done again continues after them.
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

  perform 1 from public.topics
  where id = p_topic_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'That topic no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;

  delete from public.revisions where topic_id = p_topic_id and completed_at is null;
  update public.topics
  set status = 'not_started', studied_at = null
  where id = p_topic_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- complete_revision: record a revised round.
--   got_it: the next round keeps its planned gap, counted from today.
--   shaky:  the next round moves to tomorrow.
-- Later open rounds shift by the same number of days as the next one.
-- Rounds are revised in order. Completing a round twice changes nothing.
-- Returns {revision_id, topic_id, round, total_rounds, outcome,
--          next_round, next_due_on}.
-- ---------------------------------------------------------------------------
create or replace function public.complete_revision(
  p_revision_id uuid,
  p_outcome     text default 'got_it'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_rev     public.revisions%rowtype;
  v_next    public.revisions%rowtype;
  v_today   date;
  v_gap     integer;
  v_shift   integer;
  v_pending smallint;
begin
  if v_uid is null then
    raise exception 'Sign in to record revisions.' using errcode = '42501';
  end if;
  if p_outcome is null or p_outcome not in ('got_it', 'shaky') then
    raise exception 'Pick "Got it" or "Shaky".' using errcode = '22023';
  end if;

  select * into v_rev from public.revisions
  where id = p_revision_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'That revision no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;

  -- Lock the topic's rounds so concurrent completions serialise.
  perform 1 from public.revisions
  where topic_id = v_rev.topic_id
  for update;

  if v_rev.completed_at is null then
    select min(round) into v_pending from public.revisions
    where topic_id = v_rev.topic_id and completed_at is null and round < v_rev.round;
    if v_pending is not null then
      raise exception 'Revise round % of this topic first.', v_pending
        using errcode = '23514';
    end if;

    v_today := private.user_today(v_uid);

    update public.revisions
    set completed_at = now(), outcome = p_outcome
    where id = p_revision_id
    returning * into v_rev;

    select * into v_next from public.revisions
    where topic_id = v_rev.topic_id and round = v_rev.round + 1;

    if found and v_next.completed_at is null then
      v_gap := case
        when p_outcome = 'shaky' then 1
        else greatest(v_next.due_on - v_rev.due_on, 1)
      end;
      v_shift := (v_today + v_gap) - v_next.due_on;
      if v_shift <> 0 then
        update public.revisions
        set due_on = due_on + v_shift
        where topic_id = v_rev.topic_id
          and round > v_rev.round
          and completed_at is null;
      end if;
    end if;

    update public.topics
    set status = 'revised'
    where id = v_rev.topic_id and status = 'studied';
  end if;

  select * into v_next from public.revisions
  where topic_id = v_rev.topic_id and completed_at is null
  order by round
  limit 1;

  return jsonb_build_object(
    'revision_id', v_rev.id,
    'topic_id', v_rev.topic_id,
    'round', v_rev.round,
    'total_rounds', v_rev.total_rounds,
    'outcome', v_rev.outcome,
    'next_round', v_next.round,
    'next_due_on', v_next.due_on);
end;
$$;

revoke execute on function public.complete_topic(uuid) from public, anon;
revoke execute on function public.uncomplete_topic(uuid) from public, anon;
revoke execute on function public.complete_revision(uuid, text) from public, anon;
grant execute on function public.complete_topic(uuid) to authenticated;
grant execute on function public.uncomplete_topic(uuid) to authenticated;
grant execute on function public.complete_revision(uuid, text) to authenticated;
