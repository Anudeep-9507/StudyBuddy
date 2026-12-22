-- StudyBuddy: syllabus tree (subject > chapter > topic > subtopic).
--
-- Each child carries user_id and a composite foreign key to (parent id,
-- user_id), so a row can never point at another user's parent even if a
-- policy were wrong.

create table public.subjects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references public.profiles (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 80),
  position    integer not null default 0,
  exam_date   date,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);

create index subjects_user_position_idx on public.subjects (user_id, position);

create table public.chapters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  subject_id  uuid not null,
  name        text not null check (char_length(trim(name)) between 1 and 120),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete cascade
);

create index chapters_subject_position_idx on public.chapters (subject_id, position);
create index chapters_user_idx on public.chapters (user_id);

-- Topics and subtopics share one table: a subtopic has parent_topic_id set.
-- Only two levels: a subtopic's parent must be a top-level topic in the
-- same chapter (enforced by trigger below).
create table public.topics (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid(),
  chapter_id       uuid not null,
  parent_topic_id  uuid,
  name             text not null check (char_length(trim(name)) between 1 and 160),
  position         integer not null default 0,
  status           text not null default 'not_started'
                     check (status in ('not_started', 'studied', 'revised')),
  studied_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, user_id),
  check (parent_topic_id is null or parent_topic_id <> id),
  check ((status = 'not_started') = (studied_at is null)),
  foreign key (chapter_id, user_id)
    references public.chapters (id, user_id) on delete cascade,
  foreign key (parent_topic_id, user_id)
    references public.topics (id, user_id) on delete cascade
);

create index topics_chapter_position_idx on public.topics (chapter_id, position);
create index topics_parent_idx on public.topics (parent_topic_id) where parent_topic_id is not null;
create index topics_user_status_idx on public.topics (user_id, status);

create or replace function private.check_topic_tree()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent public.topics%rowtype;
begin
  if new.parent_topic_id is not null then
    select * into v_parent from public.topics where id = new.parent_topic_id;
    if v_parent.parent_topic_id is not null then
      raise exception 'Subtopics cannot have subtopics. Pick a topic as the parent.'
        using errcode = '23514';
    end if;
    if v_parent.chapter_id <> new.chapter_id then
      raise exception 'A subtopic must be in the same chapter as its topic.'
        using errcode = '23514';
    end if;
    if tg_op = 'UPDATE' and exists (
      select 1 from public.topics c where c.parent_topic_id = new.id
    ) then
      raise exception 'This topic has subtopics, so it cannot become a subtopic.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger topics_check_tree
  before insert or update of parent_topic_id, chapter_id on public.topics
  for each row execute function private.check_topic_tree();

-- Moving a topic to another chapter moves its subtopics with it.
create or replace function private.move_subtopics()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.topics set chapter_id = new.chapter_id
  where parent_topic_id = new.id and chapter_id <> new.chapter_id;
  return null;
end;
$$;

create trigger topics_move_subtopics
  after update of chapter_id on public.topics
  for each row
  when (new.parent_topic_id is null and new.chapter_id is distinct from old.chapter_id)
  execute function private.move_subtopics();

create trigger subjects_updated_at before update on public.subjects
  for each row execute function private.set_updated_at();
create trigger chapters_updated_at before update on public.chapters
  for each row execute function private.set_updated_at();
create trigger topics_updated_at before update on public.topics
  for each row execute function private.set_updated_at();

-- Owner-only access.
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.topics   enable row level security;

create policy "Subjects: owner" on public.subjects for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Chapters: owner" on public.chapters for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Topics: owner" on public.topics for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.subjects, public.chapters, public.topics from anon;

-- ---------------------------------------------------------------------------
-- Coverage. A topic counts once it is studied; its subtopics are detail
-- inside it and are reported separately. A chapter counts as studied when
-- it has topics and all of them are studied (revised when all revised).
-- Views run with the caller's rights, so RLS still applies.
-- ---------------------------------------------------------------------------
create view public.chapter_coverage
with (security_invoker = true) as
select
  c.id         as chapter_id,
  c.subject_id,
  c.user_id,
  count(t.id)                                              as topics_total,
  count(t.id) filter (where t.status in ('studied', 'revised')) as topics_studied,
  count(t.id) filter (where t.status = 'revised')          as topics_revised
from public.chapters c
left join public.topics t
  on t.chapter_id = c.id and t.parent_topic_id is null
group by c.id;

create view public.subject_coverage
with (security_invoker = true) as
select
  s.id      as subject_id,
  s.user_id,
  count(cc.chapter_id)                                              as chapters_total,
  count(cc.chapter_id) filter (where cc.topics_total > 0
                                 and cc.topics_studied = cc.topics_total) as chapters_studied,
  count(cc.chapter_id) filter (where cc.topics_total > 0
                                 and cc.topics_revised = cc.topics_total) as chapters_revised,
  coalesce(sum(cc.topics_total), 0)::bigint                         as topics_total,
  coalesce(sum(cc.topics_studied), 0)::bigint                       as topics_studied,
  coalesce(sum(cc.topics_revised), 0)::bigint                       as topics_revised
from public.subjects s
left join public.chapter_coverage cc on cc.subject_id = s.id
group by s.id;

revoke all on public.chapter_coverage, public.subject_coverage from anon;
