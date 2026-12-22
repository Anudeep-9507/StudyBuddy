-- StudyBuddy: fill one empty account with an established profile (a UPSC aspirant, about two months in).
--
-- Adds 4 subjects with chapters, topics and recall notes; revision rounds on the student's own ladder (mastered,
-- on track, due today and overdue); 60 days of focus sessions with a running streak; and a plan from a week ago
-- to a week ahead. Every date is relative to the day you run it, in the student's time zone, and nothing is
-- logged later than now. Profile settings are not changed.
--
-- To use it: put the account's email on the first line, then run the whole file as the database owner
-- (Supabase SQL editor, or psql). It stops if the account already has study data: run clear_account.sql first.

select set_config('studybuddy.email', 'you@example.com', false);

do $$
declare
  v_email    text := lower(trim(current_setting('studybuddy.email')));
  v_user     uuid;
  v_tz       text;
  v_goal     integer;
  v_ladder   integer[];
  v_today    date;
  v_subject  uuid;
  v_chapter  uuid;
  v_topic    uuid;
  v_parent   uuid;
  v_s        jsonb;
  v_c        jsonb;
  v_t        jsonb;
  v_sp       integer := 0;
  v_cp       integer;
  v_tp       integer;
  v_ago      integer;   -- days since the topic was studied
  v_leave    integer;   -- rounds to leave undone on purpose, so something is overdue
  v_due      date;
  v_done_on  date;
  v_shaky    boolean;
  v_open     boolean;
  v_day      date;
  v_d        integer;
  v_n        integer;
  v_start    timestamptz;
  v_minutes  integer;
  v_plan     uuid;
  v_status   text;
  v_block    record;
  v_pick_id      uuid;
  v_pick_name    text;
  v_pick_subject uuid;
  -- [name, days ago studied | "doing" | null, recall note, first round left undone]
  v_syllabus jsonb := $json$[
    {"name": "Indian Polity", "exam": "UPSC Prelims 2027", "chapters": [
      {"name": "Ch 1 · Making of the Constitution", "topics": [
        ["Historical Background", 58, "Regulating Act 1773 to Independence Act 1947"],
        ["Constituent Assembly", 56, "First met 9 Dec 1946; adopted 26 Nov 1949"],
        ["Salient Features", 53, "Longest written; federal with a unitary bias"],
        ["Preamble", 50, "Socialist, secular, integrity added by the 42nd Amendment"]]},
      {"name": "Ch 2 · Rights and Duties", "topics": [
        ["Fundamental Rights", 34, "Articles 12 to 35, Part III"],
        ["Writs", 21, "Habeas corpus, mandamus, prohibition, certiorari, quo warranto"],
        ["Directive Principles", 12, "Articles 36 to 51; not enforceable in court", 3],
        ["Fundamental Duties", 7, "Article 51A; 11 duties"]]},
      {"name": "Ch 3 · Parliament", "topics": [
        ["Lok Sabha and Rajya Sabha", 3, "543 elected seats; 245 in the Rajya Sabha"],
        ["Law-making Process", "doing", null],
        ["Money Bills", null, null],
        ["Parliamentary Committees", null, null]]},
      {"name": "Ch 4 · Judiciary", "topics": [
        ["Supreme Court", null, null],
        ["High Courts", null, null],
        ["Judicial Review", null, null]]}]},
    {"name": "Modern History", "exam": "UPSC Prelims 2027", "chapters": [
      {"name": "Ch 1 · Company Rule", "topics": [
        ["Battle of Plassey", 47, "1757, Clive against Siraj ud-Daulah"],
        ["Land Revenue Systems", 44, "Permanent, Ryotwari, Mahalwari"],
        ["Revolt of 1857", 40, "Began at Meerut, 10 May 1857"]]},
      {"name": "Ch 2 · Rise of Nationalism", "topics": [
        ["Indian National Congress", 29, "Founded 1885; W. C. Bonnerjee first president"],
        ["Partition of Bengal", 17, "1905 by Curzon; annulled 1911"],
        ["Home Rule Leagues", 5, "1916, Tilak and Annie Besant"]]},
      {"name": "Ch 3 · Gandhian Era", "topics": [
        ["Non-Cooperation Movement", 2, "1920 to 1922; ended after Chauri Chaura"],
        ["Civil Disobedience", "doing", null],
        ["Quit India Movement", null, null]]}]},
    {"name": "Geography", "exam": "UPSC Prelims 2027", "chapters": [
      {"name": "Ch 1 · Physical Geography", "topics": [
        ["Interior of the Earth", 37, "Crust, mantle, core; Moho and Gutenberg"],
        ["Plate Tectonics", 32, "Convergent, divergent, transform"],
        ["Atmospheric Circulation", 24, "Hadley, Ferrel and polar cells"]]},
      {"name": "Ch 2 · Indian Geography", "topics": [
        ["Physiographic Divisions", 14, "Six divisions; Himalaya is the youngest"],
        ["Indian Monsoon", 6, "ITCZ shift, Somali jet, Tibetan plateau", 2],
        ["River Systems", 1, "Himalayan rivers perennial, peninsular seasonal"],
        ["Soils of India", "doing", null],
        ["Natural Vegetation", null, null]]}]},
    {"name": "Indian Economy", "exam": "UPSC Prelims 2027", "chapters": [
      {"name": "Ch 1 · Basics", "topics": [
        ["National Income", 26, "GDP at market price less depreciation is NDP"],
        ["Inflation", 10, "CPI is the RBI target: 4% plus or minus 2%"],
        ["Monetary Policy", 4, "Repo, SDF, MSF, CRR, SLR"]]},
      {"name": "Ch 2 · Public Finance", "topics": [
        ["Union Budget", "doing", null],
        ["Fiscal Deficit", null, null],
        ["GST", null, null]]},
      {"name": "Ch 3 · External Sector", "topics": [
        ["Balance of Payments", null, null],
        ["Exchange Rate Regimes", null, null]]}]}
  ]$json$;
begin
  select u.id, p.timezone, p.daily_goal_minutes, p.revision_ladder
    into v_user, v_tz, v_goal, v_ladder
  from auth.users u join public.profiles p on p.id = u.id
  where lower(u.email) = v_email;
  if v_user is null then
    raise exception 'No account for %. Set the email on the first line.', v_email;
  end if;
  if exists (select 1 from public.subjects where user_id = v_user)
     or exists (select 1 from public.plan_items where user_id = v_user)
     or exists (select 1 from public.study_sessions where user_id = v_user) then
    raise exception '% already has study data. Run clear_account.sql first.', v_email;
  end if;
  v_today := (now() at time zone v_tz)::date;

  -- ------------------------------------------------------------------ syllabus and revision rounds
  for v_s in select * from jsonb_array_elements(v_syllabus) loop
    insert into public.subjects (user_id, name, exam_label, position, created_at)
    values (v_user, v_s ->> 'name', v_s ->> 'exam', v_sp, now() - interval '60 days')
    returning id into v_subject;
    v_sp := v_sp + 1;
    v_cp := 0;

    for v_c in select * from jsonb_array_elements(v_s -> 'chapters') loop
      insert into public.chapters (user_id, subject_id, name, position, created_at)
      values (v_user, v_subject, v_c ->> 'name', v_cp, now() - interval '60 days')
      returning id into v_chapter;
      v_cp := v_cp + 1;
      v_tp := 0;

      for v_t in select * from jsonb_array_elements(v_c -> 'topics') loop
        v_ago := case when jsonb_typeof(v_t -> 1) = 'number' then (v_t ->> 1)::integer end;
        v_leave := (v_t ->> 3)::integer;
        insert into public.topics (user_id, chapter_id, name, position, note, status, studied_at, created_at)
        values (
          v_user, v_chapter, v_t ->> 0, v_tp, v_t ->> 2,
          case when v_ago is not null then 'studied' when v_t ->> 1 = 'doing' then 'in_progress' else 'not_started' end,
          ((v_today - v_ago) + time '10:50') at time zone v_tz,
          now() - interval '60 days')
        returning id into v_topic;
        v_tp := v_tp + 1;
        continue when v_ago is null;

        -- Walk the ladder as complete_revision does: the next round is dated from the day this one was revised.
        v_due := v_today - v_ago + v_ladder[1];
        v_open := false;
        for r in 1 .. cardinality(v_ladder) loop
          v_open := v_open or v_due >= v_today or r = coalesce(v_leave, 0);
          v_shaky := (v_ago + r) % 6 = 0;
          v_done_on := least(v_due + case when (v_ago + r) % 5 = 0 then 1 else 0 end, v_today - 1);
          insert into public.revisions (user_id, topic_id, round, total_rounds, due_on, completed_at, outcome)
          values (
            v_user, v_topic, r, cardinality(v_ladder), v_due,
            case when not v_open then (v_done_on + time '17:40') at time zone v_tz end,
            case when not v_open then case when v_shaky then 'shaky' else 'got_it' end end);
          if r < cardinality(v_ladder) then
            v_due := case
              when v_open then v_due + greatest(v_ladder[r + 1] - v_ladder[r], 1)
              when v_shaky then v_done_on + 1
              else v_done_on + greatest(v_ladder[r + 1] - v_ladder[r], 1)
            end;
          end if;
        end loop;
        update public.topics set status = 'revised'
        where id = v_topic
          and exists (select 1 from public.revisions where topic_id = v_topic and completed_at is not null);
      end loop;
    end loop;
  end loop;

  -- One topic broken into subtopics.
  select id, chapter_id into v_parent, v_chapter
  from public.topics where user_id = v_user and name = 'Law-making Process';
  insert into public.topics (user_id, chapter_id, parent_topic_id, name, position, status) values
    (v_user, v_chapter, v_parent, 'Ordinary Bills', 0, 'in_progress'),
    (v_user, v_chapter, v_parent, 'Constitutional Amendment Bills', 1, 'not_started'),
    (v_user, v_chapter, v_parent, 'Joint Sitting', 2, 'not_started');

  -- ------------------------------------------------------------------ plan and focus sessions
  -- The same daily rhythm feeds both: sessions for the last 60 days, plan blocks from 7 days ago to 7 ahead.
  for v_d in -60 .. 7 loop
    v_day := v_today + v_d;
    v_n := abs(v_d);
    for v_block in
      select * from (values
        (1, time '06:45', 60, 'session', 'Study: '),
        (2, time '10:00', 50, 'session', 'Study: '),
        (3, time '13:00', 30, 'break',   'Lunch and a walk'),
        (4, time '17:00', 45, 'session', 'Revise: '),
        (5, time '21:30', 30, 'task',    'Current affairs notes')
      ) as b(slot, at, minutes, kind, title)
    loop
      -- What the block is about: newest studied or in-progress topics for study, older ones for revision.
      v_pick_id := null;
      v_pick_name := null;
      v_pick_subject := null;
      if v_block.kind = 'session' then
        select t.id, t.name, c.subject_id into v_pick_id, v_pick_name, v_pick_subject
        from public.topics t join public.chapters c on c.id = t.chapter_id
        where t.user_id = v_user and t.parent_topic_id is null
          and case
                when v_block.slot = 4 then t.studied_at < (v_day::timestamp at time zone v_tz)
                when v_d >= 0 then t.status = 'in_progress'
                else t.studied_at is not null
              end
        order by
          case when v_block.slot <> 4 and v_d < 0
            then abs(extract(epoch from t.studied_at - (v_day::timestamp at time zone v_tz))) end,
          case when v_block.slot = 4
            then (select min(abs(x.due_on - v_day)) from public.revisions x where x.topic_id = t.id) end,
          md5(t.name || v_n)
        offset case when v_block.slot = 2 then 1 else 0 end
        limit 1;
      end if;

      v_start := (v_day + v_block.at) at time zone v_tz;
      v_status := case
        when v_start + make_interval(mins => v_block.minutes) > now() then 'planned'
        when v_d = 0 and v_block.slot = 5 then 'planned'
        when v_n % 5 = 3 and v_block.slot = 5 then 'skipped'
        else 'done'
      end;

      v_plan := null;
      if v_d >= -7 then
        insert into public.plan_items
          (user_id, kind, title, plan_date, start_time, duration_minutes, status, completed_at, subject_id, topic_id, position)
        values (
          v_user, v_block.kind,
          v_block.title || case when v_block.kind = 'session' then coalesce(v_pick_name, 'catch up') else '' end,
          v_day, v_block.at, v_block.minutes, v_status,
          case when v_status = 'done' then v_start + make_interval(mins => v_block.minutes) end,
          case when v_block.kind = 'session' then v_pick_subject end,
          case when v_block.kind = 'session' then v_pick_id end,
          v_block.slot)
        returning id into v_plan;
      end if;

      -- Short days break the streak 19, 33, 41 and 52 days ago: only the first block was studied.
      continue when v_block.kind <> 'session' or v_status <> 'done'
        or (v_n in (19, 33, 41, 52) and v_block.slot > 1);
      v_minutes := v_block.minutes + case when v_d = 0 then 0 else (v_n * 7 + v_block.slot * 5) % 16 end;
      insert into public.study_sessions
        (user_id, technique, segments, subject_id, topic_id, plan_item_id, started_at, ended_at, focus_seconds, local_date)
      values (
        v_user, 'custom', jsonb_build_array(jsonb_build_object('kind', 'focus', 'minutes', v_minutes)),
        v_pick_subject, v_pick_id, v_plan,
        v_start, v_start + make_interval(mins => v_minutes), v_minutes * 60, v_day);
    end loop;
  end loop;
  -- A day goal above what the rhythm covers would show no streak, so say so instead of changing the setting.
  if v_goal > 155 then
    raise notice 'The daily goal is % minutes; the seeded days hold about 155 to 190, so the streak may be short.', v_goal;
  end if;
end $$;
