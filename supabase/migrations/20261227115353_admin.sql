-- The admin dashboard at /admin (Anudeep, 2026-12-27): who is an admin, the numbers they see and what they can do.
--
--   * Admins are the rows of private.admins, which the app can't reach. Add one in the SQL editor:
--       insert into private.admins (user_id) select id from auth.users where email = '...';
--   * Every admin_* function starts with private.require_admin(). There is no other way in: the app has no service key.
--   * Admins see who has an account and how much they study. They don't get notes, topics, private rooms' names or who
--     sent feedback without sharing their profile, and no function here returns those (a copy of someone's data for the
--     person themselves is the exception, and is written down).
--   * What an admin changes is written to private.admin_log. It points at people instead of naming them, so a deleted
--     account leaves no name behind.

create table private.admins (
  user_id  uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.admins enable row level security;

create table private.admin_log (
  id         bigint generated always as identity primary key,
  done_at    timestamptz not null default now(),
  admin_id   uuid references public.profiles (id) on delete set null,
  action     text not null,
  student_id uuid references public.profiles (id) on delete set null,
  detail     text
);
create index admin_log_admin_idx on private.admin_log (admin_id);
create index admin_log_student_idx on private.admin_log (student_id);
alter table private.admin_log enable row level security;
revoke all on private.admins, private.admin_log from public, anon, authenticated;

-- Read or not. Not a time: feedback only ever knows its day.
alter table public.feedback add column done boolean not null default false;

-- ---------- Announcements ----------
create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  message    text not null check (char_length(btrim(message)) between 1 and 280),
  created_at timestamptz not null default now(),
  ends_at    timestamptz not null
);
comment on table public.announcements is 'A line from the admins at the top of every screen, until it ends.';
create index announcements_ends_at_idx on public.announcements (ends_at);
alter table public.announcements enable row level security;
revoke all on public.announcements from public, anon, authenticated;
grant select on public.announcements to authenticated;
create policy "Announcements: read live ones" on public.announcements for select to authenticated using (ends_at > now());

-- ---------- Suspended accounts ----------
-- Supabase Auth refuses their logins (auth.users.banned_until). A page that is still open keeps its access token for up to
-- an hour, so the database refuses them as well.
create function private.is_suspended(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where u.id = p_user and u.banned_until > now());
$$;
revoke execute on function private.is_suspended(uuid) from public;
grant execute on function private.is_suspended(uuid) to authenticated;

create policy "Profiles: not while suspended" on public.profiles as restrictive for all to authenticated
  using (not (select private.is_suspended((select auth.uid()))));
create policy "Study sessions: not while suspended" on public.study_sessions as restrictive for all to authenticated
  using (not (select private.is_suspended((select auth.uid()))));

-- As before, and nothing in study rooms for a suspended account.
create or replace function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to use study rooms.' using errcode = '42501';
  end if;
  if private.is_suspended(auth.uid()) then
    raise exception 'This account is suspended.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- ---------- Who is an admin ----------
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.admins a where a.user_id = auth.uid());
$$;

create function private.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only for admins.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

create function private.log_admin(p_action text, p_student uuid default null, p_detail text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.admin_log (admin_id, action, student_id, detail) values (auth.uid(), p_action, p_student, p_detail);
$$;

-- The account to change. Admins can't be suspended or deleted here, themselves included.
create function private.admin_target(p_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.profiles where id = p_id) then
    raise exception 'This account no longer exists.' using errcode = 'P0002';
  end if;
  if exists (select 1 from private.admins where user_id = p_id) then
    raise exception 'This is an admin''s account.' using errcode = '42501';
  end if;
  return p_id;
end;
$$;

-- The last sign of someone: a login, a focus session or a change to their plan.
create function private.last_active(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select u.last_sign_in_at from auth.users u where u.id = p_user),
    (select max(coalesce(s.ended_at, s.started_at)) from public.study_sessions s where s.user_id = p_user),
    (select max(a.created_at) from public.activity_log a where a.user_id = p_user));
$$;

-- ---------- Overview ----------
-- A week is the last seven days with today. Days are each student's own (study_sessions.local_date).
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.user_today(private.require_admin());
begin
  return jsonb_build_object(
    'today', v_today,
    'students', (select count(*) from public.profiles),
    'joined', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'studied', (select count(distinct s.user_id) from public.study_sessions s where s.focus_seconds > 0 and s.local_date > v_today - 7),
    'studiedBefore', (select count(distinct s.user_id) from public.study_sessions s
      where s.focus_seconds > 0 and s.local_date > v_today - 14 and s.local_date <= v_today - 7),
    'minutes', (select coalesce(sum(s.focus_seconds), 0) / 60 from public.study_sessions s where s.local_date > v_today - 7),
    'minutesBefore', (select coalesce(sum(s.focus_seconds), 0) / 60 from public.study_sessions s
      where s.local_date > v_today - 14 and s.local_date <= v_today - 7),
    'focusing', (select count(distinct s.user_id) from public.study_sessions s where s.ended_at is null
      and private.session_now(s) ->> 'phase' = 'focus' and not private.is_suspended(s.user_id)),
    'inRooms', (select count(*) from public.study_room_members m where m.left_at is null and private.seat_taken(m)),
    'newFeedback', (select count(*) from public.feedback where not done),
    'unconfirmed', (select count(*) from auth.users u join public.profiles p on p.id = u.id where u.email_confirmed_at is null),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'students', coalesce(x.students, 0), 'minutes', coalesce(x.minutes, 0)) order by d.day)
      from (select v_today - n as day from generate_series(0, 29) n) d
      left join (select s.local_date, count(distinct s.user_id) as students, sum(s.focus_seconds) / 60 as minutes
                 from public.study_sessions s where s.focus_seconds > 0 and s.local_date > v_today - 30 group by 1) x on x.local_date = d.day),
    'steps', (select jsonb_build_object(
        'confirmed', count(*) filter (where u.email_confirmed_at is not null),
        'welcomed', count(*) filter (where p.onboarded_at is not null),
        'planned', count(*) filter (where exists (select 1 from public.subjects s where s.user_id = p.id)),
        'focused', count(*) filter (where f.days > 0),
        'returned', count(*) filter (where f.days >= 3))
      from public.profiles p join auth.users u on u.id = p.id
      cross join lateral (select count(distinct s.local_date) as days from public.study_sessions s where s.user_id = p.id and s.focus_seconds > 0) f),
    'newest', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.display_name, 'email', x.email, 'joined', x.created_at) order by x.created_at desc), '[]'::jsonb)
      from (select p.id, p.display_name, p.created_at, u.email from public.profiles p join auth.users u on u.id = p.id
            order by p.created_at desc limit 5) x),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'at', x.done_at, 'action', x.action, 'detail', x.detail,
        'admin', x.admin, 'studentId', x.student_id, 'student', x.student) order by x.id desc), '[]'::jsonb)
      from (select l.*, a.display_name as admin, p.display_name as student from private.admin_log l
            left join public.profiles a on a.id = l.admin_id left join public.profiles p on p.id = l.student_id
            order by l.id desc limit 6) x));
end;
$$;

-- ---------- Students ----------
create function public.admin_students(p_search text default '', p_show text default 'all', p_page integer default 1)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.user_today(private.require_admin());
  v_find  text := lower(btrim(coalesce(p_search, '')));
begin
  return (
    with people as (
      select p.id, p.display_name, p.username, p.avatar_url, u.email, p.created_at, u.email_confirmed_at, a.at as active_at, w.minutes,
        coalesce(u.banned_until > now(), false) as suspended
      from public.profiles p
      join auth.users u on u.id = p.id
      cross join lateral (select private.last_active(p.id) as at) a
      cross join lateral (select coalesce(sum(s.focus_seconds), 0) / 60 as minutes from public.study_sessions s
                          where s.user_id = p.id and s.local_date > v_today - 7) w
      where v_find = '' or strpos(lower(p.display_name), v_find) > 0 or strpos(p.username, ltrim(v_find, '@')) > 0
        or strpos(lower(u.email), v_find) > 0
    ), shown as (
      select * from people x
      where case p_show
        when 'studied' then x.minutes > 0
        when 'quiet' then not x.suspended and coalesce(x.active_at, x.created_at) < now() - interval '14 days'
        when 'unconfirmed' then x.email_confirmed_at is null
        when 'suspended' then x.suspended
        else true end
    )
    select jsonb_build_object(
      'total', (select count(*) from shown),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.display_name, 'username', x.username, 'avatarUrl', x.avatar_url,
          'email', x.email, 'joined', x.created_at, 'lastActive', x.active_at, 'weekMinutes', x.minutes, 'suspended', x.suspended,
          'confirmed', x.email_confirmed_at is not null, 'admin', exists (select 1 from private.admins a where a.user_id = x.id))
          order by x.active_at desc nulls last, x.id), '[]'::jsonb)
        from (select * from shown order by active_at desc nulls last, id limit 50 offset (greatest(p_page, 1) - 1) * 50) x)));
end;
$$;

create function public.admin_student(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.user_today(private.require_admin());
begin
  return (
    select jsonb_build_object(
      'today', v_today,
      'id', p.id, 'name', p.display_name, 'username', p.username, 'avatarUrl', p.avatar_url, 'email', u.email,
      'roomName', (select v.room_name from public.room_privacy v where v.user_id = p.id),
      'joined', p.created_at, 'lastActive', private.last_active(p.id), 'confirmed', u.email_confirmed_at is not null,
      'welcomed', p.onboarded_at is not null, 'suspended', coalesce(u.banned_until > now(), false),
      'admin', exists (select 1 from private.admins a where a.user_id = p.id),
      'goalMinutes', p.daily_goal_minutes, 'timezone', p.timezone,
      'weekMinutes', (select coalesce(sum(s.focus_seconds), 0) / 60 from public.study_sessions s where s.user_id = p.id and s.local_date > v_today - 7),
      'totalMinutes', (select coalesce(sum(s.focus_seconds), 0) / 60 from public.study_sessions s where s.user_id = p.id),
      'daysStudied', (select count(distinct s.local_date) from public.study_sessions s where s.user_id = p.id and s.focus_seconds > 0),
      'bestStreak', coalesce((select t.longest_streak from public.user_streaks t where t.user_id = p.id), 0),
      'subjects', (select count(*) from public.subjects s where s.user_id = p.id),
      'mates', (select count(*) from public.friendships f where f.status = 'accepted' and p.id in (f.requester_id, f.addressee_id)),
      'blockedBy', (select count(*) from public.user_blocks b where b.blocked_id = p.id),
      'room', (select jsonb_build_object('name', case when r.privacy = 'public' then r.name end)
        from public.study_room_members m join public.study_rooms r on r.id = m.room_id
        where m.user_id = p.id and m.left_at is null and private.seat_taken(m) limit 1),
      'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'minutes', coalesce(x.minutes, 0)) order by d.day)
        from (select v_today - n as day from generate_series(0, 29) n) d
        left join (select s.local_date, sum(s.focus_seconds) / 60 as minutes from public.study_sessions s
                   where s.user_id = p.id and s.local_date > v_today - 30 group by 1) x on x.local_date = d.day))
    from public.profiles p join auth.users u on u.id = p.id where p.id = p_id);
end;
$$;

create function public.admin_update_student(p_id uuid, p_name text, p_username text, p_room_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.profiles set display_name = btrim(p_name), username = lower(btrim(p_username)) where id = p_id;
  if not found then
    raise exception 'This account no longer exists.' using errcode = 'P0002';
  end if;
  -- Without a name of their own in rooms, they go by their first name there.
  if nullif(btrim(p_room_name), '') is null then
    update public.room_privacy set room_name = null where user_id = p_id and room_name is not null;
  else
    insert into public.room_privacy (user_id, room_name) values (p_id, btrim(p_room_name))
    on conflict (user_id) do update set room_name = excluded.room_name;
  end if;
  perform private.log_admin('renamed', p_id);
end;
$$;

create function public.admin_confirm_email(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update auth.users set email_confirmed_at = now() where id = p_id and email_confirmed_at is null;
  if found then
    perform private.log_admin('confirmed', p_id);
  end if;
end;
$$;

create function public.admin_set_suspended(p_id uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.admin_target(p_id);
  if private.is_suspended(p_id) = p_suspended then
    return;
  end if;
  if p_suspended then
    update auth.users set banned_until = now() + interval '100 years' where id = p_id;
    delete from auth.sessions where user_id = p_id;
    -- Their timer, then their seat, then the room: the order everything else takes them in.
    perform 1 from public.study_sessions s where s.user_id = p_id and s.ended_at is null for update;
    perform private.give_up_seat(p_id);
    perform private.tell_lobby();
  else
    update auth.users set banned_until = null where id = p_id;
  end if;
  perform private.log_admin(case when p_suspended then 'suspended' else 'unsuspended' end, p_id);
end;
$$;

-- What delete_my_account() does, for someone who can't log in to do it themselves.
create function public.admin_delete_student(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  perform private.admin_target(p_id);
  perform 1 from public.study_sessions s where s.user_id = p_id and s.ended_at is null for update;
  perform private.give_up_seat(p_id);
  for v_room in delete from public.study_rooms where owner_id = p_id returning id loop
    perform private.tell_room(v_room, 'room');
  end loop;
  delete from auth.users where id = p_id;
  perform private.tell_lobby();
  perform private.log_admin('deleted');
end;
$$;

-- Everything someone added, for when they ask for a copy. Other people are left out, apart from study mates' usernames.
create function public.admin_export_student(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out   jsonb;
  v_rows  jsonb;
  v_table text;
begin
  perform private.require_admin();
  select jsonb_build_object('exported_at', now(), 'email', u.email, 'profile', to_jsonb(p) - 'revision_ladder') into v_out
  from public.profiles p join auth.users u on u.id = p.id where p.id = p_id;
  if v_out is null then
    raise exception 'This account no longer exists.' using errcode = 'P0002';
  end if;
  foreach v_table in array array['subjects', 'chapters', 'topics', 'revisions', 'plan_items', 'routines', 'study_sessions', 'study_days',
    'user_streaks', 'streak_goals', 'streak_modes', 'daily_targets', 'exam_plans', 'test_settings', 'tests', 'activity_log', 'room_privacy'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t) - ''user_id'' - ''granted''), ''[]''::jsonb) from public.%I t where t.user_id = $1', v_table)
      into v_rows using p_id;
    v_out := v_out || jsonb_build_object(v_table, v_rows);
  end loop;
  v_out := v_out || jsonb_build_object(
    'study_mates', (select coalesce(jsonb_agg(jsonb_build_object('username', o.username, 'status', f.status, 'since', f.created_at)), '[]'::jsonb)
      from public.friendships f join public.profiles o on o.id = case when f.requester_id = p_id then f.addressee_id else f.requester_id end
      where p_id in (f.requester_id, f.addressee_id)),
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'privacy', r.privacy, 'created_at', r.created_at)), '[]'::jsonb)
      from public.study_rooms r where r.owner_id = p_id),
    'feedback', (select coalesce(jsonb_agg(jsonb_build_object('sent_on', f.sent_on, 'kind', f.kind, 'place', f.place, 'comment', f.comment)), '[]'::jsonb)
      from public.feedback f where f.shared_by = p_id));
  perform private.log_admin('exported', p_id);
  return v_out;
end;
$$;

-- ---------- Rooms ----------
-- A private room's name and people stay private; its host and how full it is are enough to act on a complaint.
create function public.admin_rooms()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', case when r.privacy = 'public' then r.name end, 'private', r.privacy = 'private', 'common', r.owner_id is null,
      'capacity', r.capacity, 'created', r.created_at, 'seated', c.seated,
      'host', case when p.id is not null then jsonb_build_object('id', p.id, 'name', p.display_name) end,
      'people', case when r.privacy = 'public' then c.people else '[]'::jsonb end)
      order by r.owner_id is null desc, c.seated desc, r.created_at desc), '[]'::jsonb)
    from public.study_rooms r
    left join public.profiles p on p.id = r.owner_id
    cross join lateral (
      select count(*) as seated, coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.display_name, 'avatarUrl', q.avatar_url) order by m.joined_at), '[]'::jsonb) as people
      from public.study_room_members m join public.profiles q on q.id = m.user_id
      where m.room_id = r.id and m.left_at is null and private.seat_taken(m)) c);
end;
$$;

create function public.admin_rename_room(p_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.study_rooms set name = btrim(p_name) where id = p_id and owner_id is not null and privacy = 'public';
  if not found then
    raise exception 'This room is no longer here.' using errcode = 'P0002';
  end if;
  perform private.tell_room(p_id, 'room');
  perform private.tell_lobby();
  perform private.log_admin('room-renamed', null, btrim(p_name));
end;
$$;

create function public.admin_close_room(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  perform private.require_admin();
  -- The same order as close_study_room(). Common rooms belong to everyone and stay.
  perform 1 from public.study_sessions s
  where s.ended_at is null and exists (select 1 from public.study_rooms r where r.id = p_id and r.owner_id is not null)
    and s.user_id in (select m.user_id from public.study_room_members m where m.room_id = p_id and m.left_at is null)
  order by s.id for update;
  delete from public.study_rooms where id = p_id and owner_id is not null
  returning case when privacy = 'public' then name else 'a private room' end into v_name;
  if v_name is null then
    raise exception 'This room is no longer here.' using errcode = 'P0002';
  end if;
  perform private.tell_room(p_id, 'room');
  perform private.tell_lobby();
  perform private.log_admin('room-closed', null, v_name);
end;
$$;

-- ---------- Feedback ----------
create function public.admin_feedback(p_done boolean default false, p_page integer default 1)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.feedback where done = p_done),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'sentOn', x.sent_on, 'kind', x.kind, 'place', x.place, 'comment', x.comment,
        'from', case when p.id is not null then jsonb_build_object('id', p.id, 'name', p.display_name, 'email', u.email) end)
        order by x.sent_on desc, x.id), '[]'::jsonb)
      from (select * from public.feedback f where f.done = p_done order by f.sent_on desc, f.id limit 50 offset (greatest(p_page, 1) - 1) * 50) x
      left join public.profiles p on p.id = x.shared_by left join auth.users u on u.id = x.shared_by));
end;
$$;

create function public.admin_set_feedback_done(p_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.feedback set done = p_done where id = p_id;
end;
$$;

create function public.admin_delete_feedback(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from public.feedback where id = p_id;
  if found then
    perform private.log_admin('feedback-deleted');
  end if;
end;
$$;

-- ---------- Announcements, for admins ----------
create function public.admin_announcements()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'message', x.message, 'from', x.created_at, 'until', x.ends_at, 'live', x.ends_at > now())
      order by x.created_at desc), '[]'::jsonb)
    from (select * from public.announcements order by created_at desc limit 20) x);
end;
$$;

-- One at a time: a new one takes the place of the one that is up.
create function public.admin_announce(p_message text, p_days integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_days is null or p_days not between 1 and 30 then
    raise exception 'Pick between 1 and 30 days.' using errcode = '22023';
  end if;
  update public.announcements set ends_at = now() where ends_at > now();
  insert into public.announcements (message, ends_at) values (btrim(p_message), now() + make_interval(days => p_days));
  perform private.log_admin('announced');
end;
$$;

create function public.admin_end_announcement()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.announcements set ends_at = now() where ends_at > now();
  if found then
    perform private.log_admin('announcement-ended');
  end if;
end;
$$;

-- ---------- Who may call what ----------
revoke execute on function private.require_admin(), private.log_admin(text, uuid, text), private.admin_target(uuid), private.last_active(uuid)
  from public, anon, authenticated;
do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.proname like 'admin\_%' or p.proname = 'is_admin') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
