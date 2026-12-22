-- StudyBuddy: what the Revision table (Stitch redesign) needs.
--
-- 1. topics.note: a one-line recall note shown in the table's Notes column
--    ("det(A - λI) = 0"). Optional, at most 140 characters, like plan notes.
-- 2. uncomplete_revision: un-ticking a spaced rep in the table. Only the
--    latest revised round of a topic can be undone, so rounds stay in order.
--    The round opens again on its own due date, and the later open rounds
--    move back so the next one keeps the ladder's gap from it.
-- 3. The revision ladder becomes 1, 3, 7, 21 days (four reps), as in the
--    design (Anudeep, 2026-12-20). Profiles still on the old default move to
--    it; topics already scheduled keep the rounds they have.

alter table public.profiles
  alter column revision_ladder set default '{1,3,7,21}';
update public.profiles
  set revision_ladder = '{1,3,7,21}'
  where revision_ladder = '{1,3,7,14,30}';

alter table public.topics
  add column note text check (char_length(note) <= 140);

comment on column public.topics.note is
  'Short recall note shown beside the topic on the Revision screen.';

-- ---------------------------------------------------------------------------
-- uncomplete_revision: undo a revised round.
-- Returns {revision_id, topic_id, round, next_due_on}.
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
      select p.revision_ladder into v_ladder from public.profiles p where p.id = v_uid;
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

revoke execute on function public.uncomplete_revision(uuid) from public, anon;
grant execute on function public.uncomplete_revision(uuid) to authenticated;
