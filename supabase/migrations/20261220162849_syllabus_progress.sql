-- StudyBuddy: syllabus progress states and subject exam labels (Syllabus redesign).
--
-- Topics gain an 'in_progress' status between 'not_started' and 'studied':
-- the student has started the topic but not finished it, so no revisions are
-- scheduled yet. studied_at stays null until the topic is studied.
-- Subjects gain a free-text exam_label ("MCAT · May 18").

alter table public.topics drop constraint topics_status_check;
alter table public.topics add constraint topics_status_check
  check (status in ('not_started', 'in_progress', 'studied', 'revised'));

alter table public.topics drop constraint topics_check1;
alter table public.topics add constraint topics_studied_at_check
  check ((status in ('not_started', 'in_progress')) = (studied_at is null));

alter table public.subjects
  add column exam_label text check (exam_label is null or char_length(trim(exam_label)) between 1 and 60);

-- complete_topic: an in-progress topic is not studied yet, so it schedules
-- revisions like a not-started one. Body otherwise unchanged.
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

  if v_topic.status not in ('not_started', 'in_progress') then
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

-- start_topic: mark a not-started topic in progress. Other states are left alone.
create or replace function public.start_topic(p_topic_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to change topics.' using errcode = '42501';
  end if;
  update public.topics set status = 'in_progress'
  where id = p_topic_id and user_id = auth.uid() and status = 'not_started';
  if not found and not exists (select 1 from public.topics where id = p_topic_id and user_id = auth.uid()) then
    raise exception 'That topic no longer exists. Refresh and try again.'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.start_topic(uuid) from public, anon;
grant execute on function public.start_topic(uuid) to authenticated;
