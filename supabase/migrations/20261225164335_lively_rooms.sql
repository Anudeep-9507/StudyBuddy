-- StudyBuddy: rooms that feel like studying together (Anudeep, 2026-12-25).
--
--   1. What happens in a room is written down as it happens (room_events): who sat down, started, took a break, finished,
--      kept their streak, cheered. Clients only hear "something happened" and read my_study_room() again, so what each
--      person sees is decided in one place: here.
--   2. Everyone decides who sees what (room_privacy) and can block someone (user_blocks). private.view_of() answers what
--      one person may see of another, and every function that shows people goes through it. The host of a room can remove
--      people, lock it, change its code, hand it over, and say who invites, runs the timer and may cheer.
--   3. A room has a shared total for the day, counted from real study (study_spans.room_id). In a study hall people can
--      start a sprint together, and any two people can pair up.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Who may see or do what. everyone: anyone in the room. known: study mates, and people in a private room with you.
-- friends: study mates only. Someone without a row has the defaults.
create table public.room_privacy (
  user_id      uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  see_name     text not null default 'everyone' check (see_name in ('everyone', 'known', 'friends')),
  see_subject  text not null default 'known' check (see_subject in ('everyone', 'known', 'friends', 'nobody')),
  see_time     text not null default 'everyone' check (see_time in ('everyone', 'known', 'friends', 'nobody')),
  see_streak   text not null default 'everyone' check (see_streak in ('everyone', 'known', 'friends', 'nobody')),
  who_cheer    text not null default 'everyone' check (who_cheer in ('everyone', 'known', 'friends', 'nobody')),
  who_ask      text not null default 'everyone' check (who_ask in ('everyone', 'known', 'friends', 'nobody')),
  -- Study mates see whether you're studying, and where, outside the room you share.
  show_mates   boolean not null default true
);

create table public.user_blocks (
  blocker_id  uuid not null references public.profiles (id) on delete cascade,
  blocked_id  uuid not null references public.profiles (id) on delete cascade,
  -- The name the blocker saw, to find them again in Settings.
  label       text not null,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

create table public.room_events (
  id          bigint generated always as identity primary key,
  room_id     uuid not null references public.study_rooms (id) on delete cascade,
  actor_id    uuid not null references public.profiles (id) on delete cascade,
  target_id   uuid references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('joined', 'focus', 'break', 'back', 'done', 'day', 'pair', 'sprint', 'sprint_done', 'host',
                                            'clap', 'fire', 'strong', 'wave', 'nudge')),
  -- Minutes for focus, done and sprint; the streak for day; how many made it for sprint_done.
  value       integer,
  created_at  timestamptz not null default now()
);
create index room_events_room_idx on public.room_events (room_id, id desc);
create index room_events_actor_idx on public.room_events (actor_id, created_at);
create index room_events_target_idx on public.room_events (target_id) where target_id is not null;

-- Two people studying side by side. It shows while both sit in the same room, and ends after 12 hours.
create table public.room_pairs (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles (id) on delete cascade,
  addressee_id  uuid not null references public.profiles (id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'ended')),
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz,
  check (requester_id <> addressee_id)
);
create index room_pairs_requester_idx on public.room_pairs (requester_id, created_at);
create index room_pairs_addressee_idx on public.room_pairs (addressee_id, created_at);

-- A stretch of focus everyone who joined tries to finish, each on their own timer.
create table public.room_sprints (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid references public.study_rooms (id) on delete set null,
  starter_id   uuid references public.profiles (id) on delete set null,
  minutes      smallint not null check (minutes in (15, 25, 50)),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  finished_at  timestamptz
);
create index room_sprints_room_idx on public.room_sprints (room_id, ends_at desc);

create table public.room_sprint_people (
  sprint_id  uuid not null references public.room_sprints (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  made_it    boolean,
  primary key (sprint_id, user_id)
);
create index room_sprint_people_user_idx on public.room_sprint_people (user_id) where made_it;

alter table public.study_rooms
  -- Nobody new gets in. People who have sat there can come back.
  add column locked     boolean not null default false,
  add column reactions  boolean not null default true,
  add column timer_by   text not null default 'host' check (timer_by in ('host', 'everyone')),
  add column invites_by text not null default 'everyone' check (invites_by in ('host', 'everyone'));

-- The host took them out. They can't come back until the host lets them.
alter table public.study_room_members add column removed_at timestamptz;

-- The room the study happened in.
alter table public.study_spans add column room_id uuid references public.study_rooms (id) on delete set null;
create index study_spans_room_idx on public.study_spans (room_id, ended_at) where room_id is not null;

-- ---------------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------------
create function private.are_mates(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
    and (f.requester_id, f.addressee_id) in ((a, b), (b, a)));
$$;

create function private.is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.user_blocks x where (x.blocker_id, x.blocked_id) in ((a, b), (b, a)));
$$;

create function private.allows(p_level text, p_mates boolean, p_private boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_level when 'everyone' then true when 'known' then p_mates or p_private when 'friends' then p_mates else false end;
$$;

-- What p_viewer may see of p_person, and do to them, in a private or a public room. Between two people of whom one
-- blocked the other nothing is left but that someone is there. In plpgsql, which keeps its plan: it is asked for everyone
-- in a room.
create function private.view_of(p_viewer uuid, p_person uuid, p_private boolean)
returns table (blocked boolean, mates boolean, named boolean, name text, avatar text, subject boolean, clock boolean, streak boolean,
               cheer boolean, ask boolean, elsewhere boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query select b.x, m.x, n.x,
    case when n.x then split_part(trim(p.display_name), ' ', 1) else 'Someone' end,
    case when n.x then p.avatar_url end,
    me.x or not b.x and private.allows(coalesce(v.see_subject, 'known'), m.x, p_private),
    me.x or not b.x and private.allows(coalesce(v.see_time, 'everyone'), m.x, p_private),
    me.x or not b.x and private.allows(coalesce(v.see_streak, 'everyone'), m.x, p_private),
    not me.x and not b.x and private.allows(coalesce(v.who_cheer, 'everyone'), m.x, p_private),
    not me.x and not b.x and private.allows(coalesce(v.who_ask, 'everyone'), m.x, p_private),
    me.x or m.x and coalesce(v.show_mates, true)
  from public.profiles p
  left join public.room_privacy v on v.user_id = p.id
  cross join lateral (select p.id = p_viewer as x) me
  cross join lateral (select not me.x and exists (select 1 from public.user_blocks k where (k.blocker_id, k.blocked_id) in ((p_viewer, p.id), (p.id, p_viewer))) as x) b
  cross join lateral (select not me.x and not b.x and exists (select 1 from public.friendships f where f.status = 'accepted'
    and (f.requester_id, f.addressee_id) in ((p_viewer, p.id), (p.id, p_viewer))) as x) m
  cross join lateral (select me.x or not b.x and private.allows(coalesce(v.see_name, 'everyone'), m.x, p_private) as x) n
  where p.id = p_person;
end;
$$;

-- The seat someone holds now.
create function private.seat_of(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.room_id from public.study_room_members m where m.user_id = p_user and private.seat_taken(m);
$$;

create or replace function private.knows_study_room(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_room_members m
    where m.room_id = p_room and m.user_id = (select auth.uid()) and m.removed_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- What happens in a room
-- ---------------------------------------------------------------------------
create function private.tell_moment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell_room(new.room_id, 'moment');
  return null;
end;
$$;
create trigger room_events_tell after insert on public.room_events for each row execute function private.tell_moment();

-- Writes down what someone did, in the room they sit in. The same thing twice in a row is one thing: starting and
-- stopping, or a connection that comes and goes, is no news.
create function private.note_moment(p_user uuid, p_kind text, p_value integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  select m.room_id into v_room from public.study_room_members m where m.user_id = p_user and m.left_at is null;
  if v_room is null or exists (
    select 1 from public.room_events e
    where e.actor_id = p_user and e.room_id = v_room and e.kind = p_kind
      and e.created_at > now() - case when p_kind = 'joined' then interval '10 minutes' else interval '1 minute' end) then
    return;
  end if;
  insert into public.room_events (room_id, actor_id, kind, value) values (v_room, p_user, p_kind, p_value);
end;
$$;

-- A day that starts to count for the streak.
create function private.note_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.day = private.user_today(new.user_id) then
    perform private.note_moment(new.user_id, 'day', new.streak);
  end if;
  return null;
end;
$$;
create trigger study_days_note after update of status on public.study_days
  for each row when (new.status = 'completed' and old.status is distinct from 'completed') execute function private.note_day();

-- ---------------------------------------------------------------------------
-- Study time, by room
-- ---------------------------------------------------------------------------

-- As before, and it remembers the room they sit in.
create or replace function private.add_study(p_user uuid, p_source text, p_session uuid, p_ranges tstzmultirange)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_range tstzrange;
  v_room  uuid;
begin
  -- Deleting an account closes its rooms, which counts everyone's time there, the owner's too.
  if isempty(p_ranges) or not exists (select 1 from public.profiles where id = p_user) then
    return;
  end if;
  select m.room_id into v_room from public.study_room_members m where m.user_id = p_user and m.left_at is null;
  for v_range in select unnest(p_ranges) loop
    update public.study_spans set ended_at = upper(v_range)
    where user_id = p_user and source = p_source and session_id is not distinct from p_session and ended_at = lower(v_range)
      and room_id is not distinct from v_room;
    if not found then
      insert into public.study_spans (user_id, source, session_id, started_at, ended_at, room_id)
      values (p_user, p_source, p_session, lower(v_range), upper(v_range), v_room);
    end if;
  end loop;
end;
$$;

-- Counts the running focus so far, before someone changes seats: track_session() records it when this column is set.
create function private.settle_focus(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.study_sessions set run_started_at = run_started_at
  where user_id = p_user and ended_at is null and run_started_at is not null;
$$;

create function private.seconds_in(p_ranges tstzmultirange)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(round(sum(extract(epoch from upper(x) - lower(x)))), 0)::integer from unnest(p_ranges) x;
$$;

create function private.day_start(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select private.user_today(p.id)::timestamp at time zone p.timezone from public.profiles p where p.id = p_user;
$$;

-- What someone studied since then, what their timer and their room's are counting right now included.
create function private.studied_now(p_user uuid, p_from timestamptz)
returns tstzmultirange
language sql
stable
security definer
set search_path = ''
as $$
  select (private.studied(p_user, p_from, now()) + coalesce((
      select private.seat_ranges(m, r, m.counted_until, now()) from public.study_room_members m
      join public.study_rooms r on r.id = m.room_id where m.user_id = p_user and private.seat_taken(m)), '{}'::tstzmultirange))
    * tstzmultirange(tstzrange(p_from, now()));
$$;

-- Everyone's study in a room since then, added up. Time someone spent on two timers at once counts once.
create function private.room_seconds(p_room uuid, p_from timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(private.seconds_in(u.ranges)), 0) from (
    select x.user_id, range_agg(x.r) * tstzmultirange(tstzrange(p_from, now())) as ranges
    from (
      select s.user_id, tstzrange(s.started_at, s.ended_at) as r from public.study_spans s
      where s.room_id = p_room and s.ended_at > p_from
      union all
      select m.user_id, unnest(private.session_ranges(s, 'focus', s.run_started_at, now()))
      from public.study_room_members m join public.study_sessions s on s.user_id = m.user_id and s.ended_at is null and s.run_started_at is not null
      where m.room_id = p_room and private.seat_taken(m)
      union all
      select m.user_id, unnest(private.seat_ranges(m, r, m.counted_until, now()))
      from public.study_room_members m join public.study_rooms r on r.id = m.room_id
      where m.room_id = p_room and private.seat_taken(m)
    ) x
    group by x.user_id
  ) u;
$$;

-- What someone has earned, one of each kind, the rarest first.
create function private.room_badges(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.badge order by x.rank desc, x.badge), '[]'::jsonb) from (
    select case when s.n >= 100 then 'streak-100' when s.n >= 30 then 'streak-30' when s.n >= 7 then 'streak-7' when s.n >= 3 then 'streak-3' end as badge,
           case when s.n >= 100 then 4 when s.n >= 30 then 3 when s.n >= 7 then 2 else 1 end as rank
    from (select longest_streak as n from public.user_streaks where user_id = p_user) s
    union all
    select case when h.n >= 500 then 'hours-500' when h.n >= 100 then 'hours-100' when h.n >= 50 then 'hours-50' when h.n >= 10 then 'hours-10' end,
           case when h.n >= 500 then 4 when h.n >= 100 then 3 when h.n >= 50 then 2 else 1 end
    from (select coalesce(sum(study_seconds), 0) / 3600 as n from public.study_days where user_id = p_user) h
    union all
    select case when k.n >= 50 then 'sprint-50' when k.n >= 10 then 'sprint-10' when k.n >= 1 then 'sprint-1' end,
           case when k.n >= 50 then 4 when k.n >= 10 then 2 else 1 end
    from (select count(*) as n from public.room_sprint_people where user_id = p_user and made_it) k
  ) x where x.badge is not null;
$$;

-- As before, and since when.
create or replace function private.session_now(s public.study_sessions)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_until timestamptz;
  v_run   tstzrange;
  v_kind  text;
begin
  if s.id is null or s.ended_at is not null then
    return null;
  end if;
  if s.paused_at is not null then
    select s.paused_at + make_interval(secs => (least(greatest(coalesce((
      select (x ->> 'minutes')::numeric from jsonb_array_elements(s.segments) x
      where jsonb_typeof(x) = 'object' and x ->> 'kind' = 'pause' and jsonb_typeof(x -> 'minutes') = 'number' limit 1), 5), 0), 1440) * 60)::double precision)
    into v_until;
    return case when v_until > now() then jsonb_build_object('phase', 'break', 'since', s.paused_at, 'until', v_until) end;
  end if;
  if private.session_end(s) <= now() then
    return null;
  end if;
  foreach v_kind in array array['focus', 'break'] loop
    select x into v_run from unnest(private.session_ranges(s, v_kind, '-infinity', private.session_end(s))) x where x @> now();
    if found then
      return jsonb_build_object('phase', v_kind, 'since', lower(v_run), 'until', upper(v_run));
    end if;
  end loop;
  return jsonb_build_object('phase', 'break', 'until', private.session_end(s));
end;
$$;

-- ---------------------------------------------------------------------------
-- Seats, as before, with what is new marked
-- ---------------------------------------------------------------------------
create or replace function private.tidy_study_rooms()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.study_room_members m set left_at = m.last_seen_at
  from (
    select s.room_id, s.user_id from public.study_room_members s
    where s.left_at is null and not private.seat_taken(s)
    for update skip locked
  ) stale
  where m.room_id = stale.room_id and m.user_id = stale.user_id;

  delete from public.study_rooms r
  using (
    select o.id from public.study_rooms o
    where o.created_at < now() - interval '7 days'
      and not exists (select 1 from public.study_room_members m
                      where m.room_id = o.id and m.last_seen_at > now() - interval '7 days')
    for update skip locked
  ) old
  where r.id = old.id;

  -- New: yesterday's news isn't kept.
  delete from public.room_events e using (
    select o.id from public.room_events o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where e.id = old.id;
  delete from public.room_pairs p using (
    select o.id from public.room_pairs o where o.created_at < now() - interval '1 day' limit 500 for update skip locked) old
  where p.id = old.id;
end;
$$;

create or replace function private.give_up_seat(p_user uuid, p_except uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  -- New: the focus until now belongs to the room they are leaving.
  perform private.settle_focus(p_user);
  for v_room in
    update public.study_room_members set left_at = now()
    where user_id = p_user and left_at is null and room_id is distinct from p_except
    returning room_id
  loop
    -- The last one out stops the timer.
    if not exists (select 1 from public.study_room_members m where m.room_id = v_room and private.seat_taken(m)) then
      update public.study_rooms
      set timer_phase = 'focus', timer_round = 1, timer_started_at = null, timer_paused_at = null,
          timer_version = timer_version + 1
      where id = v_room and timer_started_at is not null;
    end if;
    perform private.tell_room(v_room, 'members');
  end loop;
end;
$$;

create or replace function private.take_seat(p_user uuid, p_room uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  public.study_rooms%rowtype;
  v_taken integer;
  v_new   boolean;
begin
  -- New. Before the room, which is the order starting a timer takes these two in.
  perform private.settle_focus(p_user);
  -- Not "for update": that would make anyone who only counts study in this room wait.
  select * into v_room from public.study_rooms r where r.id = p_room for no key update;
  if not found then
    return false;
  end if;
  select count(*) into v_taken from public.study_room_members m
  where m.room_id = p_room and m.user_id <> p_user and private.seat_taken(m);
  if v_taken >= v_room.capacity then
    return false;
  end if;

  perform private.give_up_seat(p_user, p_room);
  v_new := not exists (select 1 from public.study_room_members m where m.room_id = p_room and m.user_id = p_user and private.seat_taken(m));
  -- A timer left running in an empty room (everyone lost their connection) starts fresh.
  if v_taken = 0 and v_new then
    update public.study_rooms
    set timer_phase = 'focus', timer_round = 1, timer_started_at = null, timer_paused_at = null,
        timer_version = timer_version + 1
    where id = p_room and timer_started_at is not null;
  end if;

  insert into public.study_room_members as m (room_id, user_id) values (p_room, p_user)
  on conflict (room_id, user_id) do update
    set joined_at = case when private.seat_taken(m) then m.joined_at else now() end,
        desk_status = case when private.seat_taken(m) then m.desk_status else 'auto' end,
        last_seen_at = now(), left_at = null, removed_at = null;

  perform private.tell_room(p_room, 'members');
  perform private.tell_lobby();
  if v_new then
    perform private.note_moment(p_user, 'joined');
  end if;
  return true;
end;
$$;

-- New: nobody is put back where they were removed, in the room of someone they blocked or who blocked them, or in a hall
-- where such a person sits.
create or replace function private.seat_user(p_user uuid, p_not uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_name text;
begin
  select m.room_id into v_room from public.study_room_members m where m.user_id = p_user and m.left_at is null;
  if found then
    return v_room;
  end if;

  for v_room in
    select r.id from public.study_rooms r
    left join public.study_room_members m on m.room_id = r.id and m.user_id = p_user
    cross join lateral (
      -- A seat that ran out by itself ends at the moment it was last renewed.
      select coalesce(m.left_at = m.last_seen_at and m.left_at > now() - interval '3 hours', false) as dropped
    ) x
    where r.id is distinct from p_not and m.removed_at is null
      and (r.owner_id is null or not private.is_blocked(p_user, r.owner_id))
      and (x.dropped or (r.privacy = 'private' and (r.owner_id = p_user or (m.user_id is not null and private.are_mates(p_user, r.owner_id)))))
    order by x.dropped desc, m.last_seen_at desc nulls last, r.created_at desc
    limit 10
  loop
    if private.take_seat(p_user, v_room) then
      return v_room;
    end if;
  end loop;

  -- One at a time, so two people can't open two halls at once. The fullest one with a seat goes first: company.
  perform pg_advisory_xact_lock(hashtextextended('study-hall', 0));
  for v_room in
    select r.id from public.study_rooms r
    cross join lateral (
      select count(*) as seated, coalesce(bool_or(private.is_blocked(p_user, m.user_id)), false) as avoid
      from public.study_room_members m where m.room_id = r.id and private.seat_taken(m)) c
    where r.owner_id is null and r.id is distinct from p_not and c.seated < r.capacity and not c.avoid
    order by c.seated desc, r.created_at, r.id
  loop
    if private.take_seat(p_user, v_room) then
      return v_room;
    end if;
  end loop;

  select 'Study hall' || case when n = 1 then '' else ' ' || n end into v_name
  from generate_series(1, (select count(*) + 1 from public.study_rooms where owner_id is null)) n
  where not exists (select 1 from public.study_rooms r
                    where r.owner_id is null and r.name = 'Study hall' || case when n = 1 then '' else ' ' || n end)
  order by n limit 1;
  insert into public.study_rooms (owner_id, name, privacy, capacity) values (null, v_name, 'public', 20) returning id into v_room;
  perform private.take_seat(p_user, v_room);
  return v_room;
end;
$$;

create or replace function public.join_study_room(p_room_id uuid default null, p_invite_code text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := private.require_user();
  v_room  public.study_rooms%rowtype;
  v_code  text := nullif(lower(trim(p_invite_code)), '');
  v_seat  public.study_room_members%rowtype;
begin
  perform private.tidy_study_rooms();
  -- Before the room, which is the order every other change takes these two in.
  perform 1 from public.study_sessions where user_id = v_user and ended_at is null for update;

  select * into v_room from public.study_rooms r
  where case when p_room_id is null then r.invite_code = v_code else r.id = p_room_id end
  for no key update;
  if not found or (v_room.privacy = 'private' and v_room.invite_code is distinct from v_code
                   and v_room.owner_id <> v_user and not private.knows_study_room(v_room.id))
     or private.is_blocked(v_user, v_room.owner_id) then
    if p_room_id is null then
      raise exception 'That invite code doesn''t match a room. Check it and try again.' using errcode = 'P0002';
    end if;
    raise exception 'That room isn''t open any more. Pick another one.' using errcode = 'P0002';
  end if;
  -- New: the host's word on who gets in.
  select * into v_seat from public.study_room_members m where m.room_id = v_room.id and m.user_id = v_user;
  if v_seat.removed_at is not null then
    raise exception 'The host removed you from this room. Only they can let you back in.' using errcode = '42501';
  end if;
  if v_room.locked and v_room.owner_id <> v_user and v_seat.user_id is null then
    raise exception 'This room is locked. Ask the host to open it.' using errcode = '42501';
  end if;

  update public.study_sessions set roomed = true where user_id = v_user and ended_at is null and not roomed;
  if not private.take_seat(v_user, v_room.id) then
    raise exception 'This room is full. Try again when someone leaves.' using errcode = '23514';
  end if;
  return v_room.id;
end;
$$;

-- New: tells someone who was removed.
create or replace function public.keep_study_seat(p_room_id uuid, p_announce boolean default false, p_status text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_seat public.study_room_members%rowtype;
begin
  update public.study_room_members m set last_seen_at = now(), desk_status = coalesce(p_status, m.desk_status)
  where m.room_id = p_room_id and m.user_id = v_user and private.seat_taken(m);
  if found then
    if p_announce then
      perform private.tell_room(p_room_id, 'members');
    end if;
    return 'kept';
  end if;
  select * into v_seat from public.study_room_members m where m.room_id = p_room_id and m.user_id = v_user;
  if not found then
    return 'gone';
  end if;
  if v_seat.removed_at is not null then
    return 'removed';
  end if;
  -- tidy_study_rooms() ends a lapsed seat at the moment it was last seen.
  return case when v_seat.left_at is null or v_seat.left_at = v_seat.last_seen_at then 'lapsed' else 'left' end;
end;
$$;

create or replace function private.seat_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind  text;
  v_value integer;
begin
  if new.roomed and new.ended_at is null and new.paused_at is null and (tg_op = 'INSERT' or old.paused_at is not null)
     and not isempty(private.session_ranges(new, 'focus', now(), 'infinity')) then
    begin
      perform private.seat_user(new.user_id);
    exception when others then
      -- The timer starts, and counts, whatever happens to the seat.
      raise warning 'No seat for a focus session: %', sqlerrm;
    end;
  end if;

  -- New: the room hears about it.
  if tg_op = 'INSERT' then
    if new.ended_at is null then
      select round(sum(case when p ->> 'kind' = 'focus' and jsonb_typeof(p -> 'minutes') = 'number' then (p ->> 'minutes')::numeric end))
      into v_value from jsonb_array_elements(new.segments) p where jsonb_typeof(p) = 'object';
      v_kind := case when isempty(private.session_ranges(new, 'focus', '-infinity', 'infinity')) then 'break' else 'focus' end;
    end if;
  elsif new.ended_at is not null and old.ended_at is null then
    select coalesce(sum(extract(epoch from x.ended_at - x.started_at)), 0) / 60 into v_value from public.study_spans x where x.session_id = new.id;
    v_kind := case when v_value >= 5 then 'done' end;
  elsif new.ended_at is null and (new.paused_at is null) <> (old.paused_at is null) then
    v_kind := case when new.paused_at is null then 'back' else 'break' end;
  end if;
  if v_kind is not null then
    begin
      perform private.note_moment(new.user_id, v_kind, v_value);
    exception when others then
      raise warning 'No news of a focus session: %', sqlerrm;
    end;
  end if;

  perform private.tell_room(m.room_id, 'members') from public.study_room_members m
  where m.user_id = new.user_id and m.left_at is null;
  return null;
end;
$$;

create or replace function private.track_room_timer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seat public.study_room_members%rowtype;
begin
  for v_seat in
    select * from public.study_room_members m where m.room_id = old.id and m.left_at is null for update skip locked
  loop
    perform private.add_study(v_seat.user_id, 'room', null, private.seat_ranges(v_seat, old, v_seat.counted_until,
      case when v_seat.last_seen_at > now() - interval '3 minutes' then now() else v_seat.last_seen_at end));
    if tg_op = 'UPDATE' then
      update public.study_room_members set counted_until = now() where room_id = v_seat.room_id and user_id = v_seat.user_id;
    elsif exists (select 1 from public.study_sessions s where s.user_id = v_seat.user_id and s.ended_at is null
                    and s.paused_at is null and s.roomed)
      and exists (select 1 from public.profiles p where p.id = v_seat.user_id) then
      -- The room closes around someone who is focusing: they get a seat elsewhere.
      delete from public.study_room_members where room_id = old.id and user_id = v_seat.user_id;
      perform private.seat_user(v_seat.user_id, old.id);
    end if;
  end loop;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- As before. New: in a room where the host allows it, everyone runs the timer.
create or replace function public.control_room_timer(p_room_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.study_rooms%rowtype;
  v_at   record;
begin
  select * into v_room from public.study_rooms where id = p_room_id for no key update;
  if not found or not private.in_study_room(p_room_id) then
    raise exception 'You''re not in this room any more. Join it again.' using errcode = 'P0002';
  end if;
  if v_room.owner_id is null then
    raise exception 'Everyone runs their own timer in a study hall.' using errcode = '42501';
  end if;
  if v_room.timer_by = 'host' and v_room.owner_id <> v_user and exists (
    select 1 from public.study_room_members m
    where m.room_id = p_room_id and m.user_id = v_room.owner_id and private.seat_taken(m)
  ) then
    raise exception 'The host runs this room''s timer.' using errcode = '42501';
  end if;

  select * into v_at from private.room_phase(v_room);
  -- Two people can press the same button at once: the second press changes nothing.
  if p_action = 'start' and v_room.timer_started_at is null then
    v_room.timer_phase := 'focus';
    v_room.timer_round := 1;
    v_room.timer_started_at := now();
  elsif p_action = 'pause' and v_room.timer_started_at is not null and v_room.timer_paused_at is null then
    v_room.timer_paused_at := now();
  elsif p_action = 'resume' and v_room.timer_paused_at is not null then
    v_room.timer_started_at := v_room.timer_started_at + (now() - v_room.timer_paused_at);
    v_room.timer_paused_at := null;
  elsif p_action = 'skip' and v_room.timer_started_at is not null then
    v_room.timer_round := v_at.round + case when v_at.phase = 'break' then 1 else 0 end;
    v_room.timer_phase := case when v_at.phase = 'focus' then 'break' else 'focus' end;
    v_room.timer_started_at := now();
    v_room.timer_paused_at := null;
  elsif p_action = 'reset' and v_room.timer_started_at is not null then
    v_room.timer_phase := 'focus';
    v_room.timer_round := 1;
    v_room.timer_started_at := null;
    v_room.timer_paused_at := null;
  elsif p_action in ('start', 'pause', 'resume', 'skip', 'reset') then
    return private.room_timer(v_room);
  else
    raise exception 'Unknown timer action.' using errcode = '22023';
  end if;

  v_room.timer_version := v_room.timer_version + 1;
  update public.study_rooms
  set timer_phase = v_room.timer_phase, timer_round = v_room.timer_round, timer_started_at = v_room.timer_started_at,
      timer_paused_at = v_room.timer_paused_at, timer_version = v_room.timer_version
  where id = p_room_id;
  perform private.tell_room(p_room_id, 'timer', private.room_timer(v_room));
  perform private.tell_lobby();
  return private.room_timer(v_room);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cheers and nudges
-- ---------------------------------------------------------------------------

-- A cheer for someone, or for the whole room without a target, or a nudge for someone who isn't focusing.
create function public.room_signal(p_kind text, p_target uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.study_rooms%rowtype;
  v_view record;
begin
  if p_kind not in ('clap', 'fire', 'strong', 'wave', 'nudge') or (p_kind = 'nudge' and p_target is null) then
    raise exception 'Unknown reaction.' using errcode = '22023';
  end if;
  -- One at a time per person, so quick taps can't pass the limits.
  perform pg_advisory_xact_lock(hashtextextended('signal ' || v_user, 0));
  select * into v_room from public.study_rooms where id = private.seat_of(v_user);
  if not found then
    raise exception 'Take a seat in a room first.' using errcode = 'P0002';
  end if;
  if not v_room.reactions then
    raise exception 'The host has turned reactions off in this room.' using errcode = '42501';
  end if;
  if p_target is not null then
    if p_target = v_user or private.seat_of(p_target) is distinct from v_room.id then
      raise exception 'They''ve just left the room.' using errcode = 'P0002';
    end if;
    select * into v_view from private.view_of(v_user, p_target, v_room.privacy = 'private');
    if not v_view.cheer then
      raise exception 'They aren''t taking reactions right now.' using errcode = '42501';
    end if;
  end if;
  if p_kind = 'nudge' then
    if exists (select 1 from public.study_sessions s where s.user_id = p_target and s.ended_at is null and private.session_now(s) ->> 'phase' = 'focus')
      or exists (select 1 from public.study_room_members m where m.user_id = p_target and private.seat_taken(m)
                   and not isempty(private.seat_ranges(m, v_room, now(), now() + interval '1 second'))) then
      raise exception 'They''re focusing already.' using errcode = '23514';
    end if;
    if exists (select 1 from public.room_events e where e.actor_id = v_user and e.target_id = p_target and e.kind = 'nudge'
                 and e.created_at > now() - interval '10 minutes') then
      raise exception 'You nudged them a moment ago. Give them a little time.' using errcode = '23514';
    end if;
  elsif (select count(*) >= 30 or count(*) filter (where e.target_id is not distinct from p_target) >= 6 from public.room_events e
         where e.actor_id = v_user and e.kind in ('clap', 'fire', 'strong', 'wave') and e.created_at > now() - interval '5 minutes') then
    raise exception 'That''s plenty of cheering for now. More in a few minutes.' using errcode = '23514';
  end if;
  insert into public.room_events (room_id, actor_id, target_id, kind) values (v_room.id, v_user, p_target, p_kind);
end;
$$;

-- ---------------------------------------------------------------------------
-- Study pairs
-- ---------------------------------------------------------------------------
create function private.end_pairs(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.room_pairs set status = 'ended' where status = 'accepted' and p_user in (requester_id, addressee_id);
$$;

create function private.start_pair(p_pair uuid, p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pair public.room_pairs%rowtype;
begin
  select * into v_pair from public.room_pairs where id = p_pair;
  -- One pair each, also when two people say yes to someone at the same moment.
  perform 1 from public.profiles where id in (v_pair.requester_id, v_pair.addressee_id) order by id for no key update;
  perform private.end_pairs(v_pair.requester_id);
  perform private.end_pairs(v_pair.addressee_id);
  update public.room_pairs set status = 'accepted', accepted_at = now() where id = p_pair;
  insert into public.room_events (room_id, actor_id, target_id, kind) values (p_room, v_pair.requester_id, v_pair.addressee_id, 'pair');
end;
$$;

create function public.ask_pair(p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.study_rooms%rowtype;
  v_view record;
  v_pair uuid;
begin
  -- One at a time for these two, so asking each other at once makes one pair.
  perform pg_advisory_xact_lock(hashtextextended('pair ' || least(v_user, p_target) || greatest(v_user, p_target), 0));
  select * into v_room from public.study_rooms where id = private.seat_of(v_user);
  if not found or p_target = v_user or private.seat_of(p_target) is distinct from v_room.id then
    raise exception 'They''ve just left the room.' using errcode = 'P0002';
  end if;
  select * into v_view from private.view_of(v_user, p_target, v_room.privacy = 'private');
  if not v_view.ask then
    raise exception 'They aren''t taking requests right now.' using errcode = '42501';
  end if;
  if exists (select 1 from public.room_pairs p where p.status = 'accepted' and p.accepted_at > now() - interval '12 hours'
               and (p.requester_id, p.addressee_id) in ((v_user, p_target), (p_target, v_user))) then
    return;
  end if;
  -- They asked first: that's a yes.
  select p.id into v_pair from public.room_pairs p
  where p.requester_id = p_target and p.addressee_id = v_user and p.status = 'pending' and p.created_at > now() - interval '10 minutes'
  order by p.created_at desc limit 1;
  if found then
    perform private.start_pair(v_pair, v_room.id);
    return;
  end if;
  -- A request that wasn't answered, or was declined, isn't sent again right away.
  if exists (select 1 from public.room_pairs p where p.requester_id = v_user and p.addressee_id = p_target
               and p.status in ('pending', 'declined') and p.created_at > now() - interval '10 minutes') then
    raise exception 'You asked them a moment ago. Give them a little time.' using errcode = '23514';
  end if;
  if (select count(*) from public.room_pairs p where p.requester_id = v_user and p.created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'You''ve asked a few people already. Wait for an answer first.' using errcode = '23514';
  end if;
  insert into public.room_pairs (requester_id, addressee_id) values (v_user, p_target);
  perform private.tell_room(v_room.id, 'moment');
end;
$$;

create function public.answer_pair(p_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room uuid := private.seat_of(auth.uid());
  v_pair public.room_pairs%rowtype;
begin
  select * into v_pair from public.room_pairs p where p.id = p_id and p.addressee_id = v_user and p.status = 'pending' for update;
  if not found or v_pair.created_at <= now() - interval '10 minutes' then
    raise exception 'That request is no longer open.' using errcode = 'P0002';
  end if;
  if not p_accept then
    -- Whoever asked isn't told: they just don't get an answer.
    update public.room_pairs set status = 'declined' where id = p_id;
    return;
  end if;
  if v_room is null or private.seat_of(v_pair.requester_id) is distinct from v_room or private.is_blocked(v_user, v_pair.requester_id) then
    raise exception 'They''ve just left the room.' using errcode = 'P0002';
  end if;
  perform private.start_pair(p_id, v_room);
end;
$$;

create function public.end_pair()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  perform private.end_pairs(v_user);
  perform private.tell_room(r, 'moment') from private.seat_of(v_user) r where r is not null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sprints
-- ---------------------------------------------------------------------------
create function public.start_sprint(p_minutes integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.study_rooms%rowtype;
  v_id   uuid;
begin
  -- The lock lets one of two people who start at the same moment through; the other joins theirs.
  select * into v_room from public.study_rooms where id = private.seat_of(v_user) for no key update;
  if not found then
    raise exception 'Take a seat in a room first.' using errcode = 'P0002';
  end if;
  if v_room.owner_id is not null then
    raise exception 'This room has its own timer.' using errcode = '23514';
  end if;
  select s.id into v_id from public.room_sprints s where s.room_id = v_room.id and s.ends_at > now();
  if found then
    return public.join_sprint(v_id);
  end if;
  insert into public.room_sprints (room_id, starter_id, minutes, starts_at, ends_at)
  values (v_room.id, v_user, p_minutes, now() + interval '1 minute', now() + interval '1 minute' + make_interval(mins => p_minutes))
  returning id into v_id;
  insert into public.room_sprint_people (sprint_id, user_id) values (v_id, v_user);
  insert into public.room_events (room_id, actor_id, kind, value) values (v_room.id, v_user, 'sprint', p_minutes);
  return v_id;
end;
$$;

create function public.join_sprint(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := private.require_user();
  v_sprint public.room_sprints%rowtype;
begin
  select * into v_sprint from public.room_sprints where id = p_id;
  if not found or v_sprint.room_id is distinct from private.seat_of(v_user) then
    raise exception 'That sprint isn''t in this room.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.room_sprint_people where sprint_id = p_id and user_id = v_user) then
    return p_id;
  end if;
  if now() > v_sprint.starts_at + interval '2 minutes' then
    raise exception 'This sprint is under way. Join the next one.' using errcode = '23514';
  end if;
  insert into public.room_sprint_people (sprint_id, user_id) values (p_id, v_user) on conflict do nothing;
  perform private.tell_room(v_sprint.room_id, 'moment');
  return p_id;
end;
$$;

-- Works out who made it, once, when the first person's app asks after the end. Making it is focusing for 80% of the
-- time, so a break or a late start of a minute or two is fine.
create function public.finish_sprint(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := private.require_user();
  v_sprint public.room_sprints%rowtype;
begin
  select * into v_sprint from public.room_sprints s where s.id = p_id
    and exists (select 1 from public.room_sprint_people p where p.sprint_id = s.id and p.user_id = v_user) for update;
  if not found or v_sprint.finished_at is not null or now() < v_sprint.ends_at then
    return;
  end if;
  update public.room_sprint_people p
  set made_it = private.seconds_in(private.studied(p.user_id, v_sprint.starts_at, v_sprint.ends_at)
                  * tstzmultirange(tstzrange(v_sprint.starts_at, v_sprint.ends_at))) >= v_sprint.minutes * 60 * 0.8
  where p.sprint_id = p_id;
  update public.room_sprints set finished_at = now() where id = p_id;
  if v_sprint.room_id is not null then
    insert into public.room_events (room_id, actor_id, kind, value)
    select v_sprint.room_id, coalesce(v_sprint.starter_id, v_user), 'sprint_done', count(*) filter (where made_it)
    from public.room_sprint_people where sprint_id = p_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The host
-- ---------------------------------------------------------------------------
create function private.require_host(p_room uuid)
returns public.study_rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.study_rooms%rowtype;
begin
  select * into v_room from public.study_rooms where id = p_room and owner_id = private.require_user() for no key update;
  if not found then
    raise exception 'Only the host can do that.' using errcode = '42501';
  end if;
  return v_room;
end;
$$;

create function public.set_room_rules(p_room_id uuid, p_locked boolean, p_reactions boolean, p_timer_by text, p_invites_by text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_host(p_room_id);
  update public.study_rooms set locked = p_locked, reactions = p_reactions, timer_by = p_timer_by, invites_by = p_invites_by where id = p_room_id;
  perform private.tell_room(p_room_id, 'room');
  perform private.tell_lobby();
end;
$$;

-- Links and codes sent before stop working.
create function public.renew_room_code(p_room_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
begin
  perform private.require_host(p_room_id);
  update public.study_rooms set invite_code = v_code where id = p_room_id;
  perform private.tell_room(p_room_id, 'room');
  return v_code;
end;
$$;

-- As before. New: the timers of the people inside are taken before their seats, the order pausing a timer takes them in,
-- so closing a room and pausing at the same moment can't block each other.
create or replace function public.close_study_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.study_sessions s
  where s.ended_at is null
    and exists (select 1 from public.study_rooms r where r.id = p_room_id and r.owner_id = auth.uid())
    and s.user_id in (select m.user_id from public.study_room_members m where m.room_id = p_room_id and m.left_at is null)
  order by s.id for update;
  delete from public.study_rooms where id = p_room_id and owner_id = private.require_user();
  if not found then
    raise exception 'Only the host can close this room.' using errcode = '42501';
  end if;
  perform private.tell_room(p_room_id, 'room');
  perform private.tell_lobby();
end;
$$;

-- Takes someone out for good, or until the host lets them back. Someone who is focusing goes on in another room, so it
-- costs them nothing.
create function private.put_out(p_room uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seated boolean := private.seat_of(p_user) is not distinct from p_room;
begin
  if v_seated then
    perform private.give_up_seat(p_user);
  end if;
  update public.study_room_members set removed_at = now() where room_id = p_room and user_id = p_user;
  if v_seated and exists (select 1 from public.study_sessions s where s.user_id = p_user and s.ended_at is null and s.roomed
                            and private.session_now(s) is not null) then
    perform private.seat_user(p_user, p_room);
  end if;
  perform private.tell_lobby();
end;
$$;

create function public.remove_from_room(p_room_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Before the room, which is the order starting a timer takes these two in.
  perform private.settle_focus(p_user) where private.seat_of(p_user) = p_room_id
    and exists (select 1 from public.study_rooms where id = p_room_id and owner_id = auth.uid());
  perform private.require_host(p_room_id);
  if p_user = auth.uid() then
    raise exception 'You''re the host. Leave or close the room instead.' using errcode = '23514';
  end if;
  perform private.put_out(p_room_id, p_user);
end;
$$;

create function public.let_back_in(p_room_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_host(p_room_id);
  update public.study_room_members set removed_at = null where room_id = p_room_id and user_id = p_user;
end;
$$;

create function public.list_removed(p_room_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar) order by m.removed_at desc), '[]'::jsonb)
  from public.study_room_members m join public.study_rooms r on r.id = m.room_id
  cross join lateral private.view_of(r.owner_id, m.user_id, r.privacy = 'private') v
  where m.room_id = p_room_id and r.owner_id = (select auth.uid()) and m.removed_at is not null;
$$;

create function public.hand_over_room(p_room_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_host(p_room_id);
  if p_user = auth.uid() or private.seat_of(p_user) is distinct from p_room_id then
    raise exception 'They''ve just left the room.' using errcode = 'P0002';
  end if;
  if private.is_blocked(auth.uid(), p_user) then
    raise exception 'They can''t host this room.' using errcode = '42501';
  end if;
  perform 1 from public.profiles where id = p_user for no key update;
  if (select count(*) from public.study_rooms where owner_id = p_user) >= 5 then
    raise exception 'They already host 5 rooms.' using errcode = '23514';
  end if;
  update public.study_rooms set owner_id = p_user where id = p_room_id;
  insert into public.room_events (room_id, actor_id, target_id, kind) values (p_room_id, auth.uid(), p_user, 'host');
  perform private.tell_room(p_room_id, 'room');
  perform private.tell_lobby();
end;
$$;

-- ---------------------------------------------------------------------------
-- Blocking
-- ---------------------------------------------------------------------------
create function public.block_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := private.require_user();
  v_room  uuid := private.seat_of(auth.uid());
  v_label text;
  v_id    uuid;
begin
  select v.name into v_label
  from private.view_of(v_user, p_user, coalesce((select r.privacy = 'private' from public.study_rooms r where r.id = v_room), false)) v;
  if v_label is null or p_user = v_user then
    raise exception 'That person isn''t here any more.' using errcode = 'P0002';
  end if;
  insert into public.user_blocks (blocker_id, blocked_id, label) values (v_user, p_user, v_label) on conflict do nothing;
  delete from public.friendships where (requester_id, addressee_id) in ((v_user, p_user), (p_user, v_user));
  update public.room_pairs set status = 'ended'
  where status in ('pending', 'accepted') and (requester_id, addressee_id) in ((v_user, p_user), (p_user, v_user));
  -- Neither stays in the other's room.
  if exists (select 1 from public.study_rooms r where r.id = private.seat_of(p_user) and r.owner_id = v_user) then
    perform private.put_out(private.seat_of(p_user), p_user);
  end if;
  if exists (select 1 from public.study_rooms r where r.id = v_room and r.owner_id = p_user) then
    perform private.give_up_seat(v_user);
    if exists (select 1 from public.study_sessions s where s.user_id = v_user and s.ended_at is null and s.roomed and private.session_now(s) is not null) then
      perform private.seat_user(v_user, v_room);
    end if;
  end if;
  for v_id in select distinct r from unnest(array[v_room, private.seat_of(v_user), private.seat_of(p_user)]) r where r is not null loop
    perform private.tell_room(v_id, 'members');
  end loop;
end;
$$;

create function public.unblock_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  delete from public.user_blocks where blocker_id = v_user and blocked_id = p_user;
  -- A block took them out of the blocker's rooms. That ends with it.
  update public.study_room_members m set removed_at = null from public.study_rooms r
  where r.id = m.room_id and r.owner_id = v_user and m.user_id = p_user and m.removed_at is not null;
  perform private.tell_room(r, 'members') from private.seat_of(v_user) r where r is not null;
end;
$$;

-- What someone changes about themselves shows at once.
create function private.tell_privacy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell_room(r, 'members') from private.seat_of(new.user_id) r where r is not null;
  perform private.tell_lobby();
  return null;
end;
$$;
create trigger room_privacy_tell after insert or update on public.room_privacy for each row execute function private.tell_privacy();

-- Friend requests keep to blocks and to who may ask.
create function private.check_friend_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_blocked(new.requester_id, new.addressee_id) or not coalesce((
    select v.ask from private.view_of(new.requester_id, new.addressee_id, coalesce((
      select r.privacy = 'private' and r.id = private.seat_of(new.addressee_id) from public.study_rooms r where r.id = private.seat_of(new.requester_id)), false)) v), false) then
    raise exception 'They aren''t taking requests right now.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger friendships_check before insert on public.friendships
  for each row when (new.status = 'pending') execute function private.check_friend_request();

-- A request, a yes and an end show at the desks of the two as well.
create function private.tell_friend_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell_room(x.r, 'members') from (
    select distinct private.seat_of(u) as r from unnest(case when tg_op = 'DELETE' then array[old.requester_id, old.addressee_id]
      else array[new.requester_id, new.addressee_id] end) u) x
  where x.r is not null;
  return null;
end;
$$;
create trigger friendships_tell_seats after insert or update or delete on public.friendships
  for each row execute function private.tell_friend_seats();

-- Asking someone from a room must not show their full name and username: only who receives a request sees who sent it.
create or replace function private.has_friend_request(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.friendships f
    where f.status = 'pending' and f.addressee_id = (select auth.uid()) and f.requester_id = p_other);
$$;

-- The requests the caller sent, with the name others see.
create function public.sent_friend_requests()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'person', jsonb_build_object('id', f.addressee_id, 'name', v.name, 'avatarUrl', v.avatar, 'username', ''))
    order by f.created_at), '[]'::jsonb)
  from public.friendships f cross join lateral private.view_of(f.requester_id, f.addressee_id, false) v
  where f.requester_id = (select auth.uid()) and f.status = 'pending';
$$;

create or replace function public.find_profile_by_username(p_username text)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.avatar_url
  from public.profiles p
  where (select auth.uid()) is not null
    and p.username = lower(trim(p_username))
    and not private.is_blocked((select auth.uid()), p.id);
$$;

-- ---------------------------------------------------------------------------
-- What the app reads. Compiling these (jit) takes longer than running them.
-- ---------------------------------------------------------------------------

-- The room the caller sits in, as they may see it.
create or replace function public.my_study_room()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set jit = off
as $$
declare
  v_user    uuid := auth.uid();
  r         public.study_rooms%rowtype;
  v_private boolean;
  v_host    boolean;
  v_from    timestamptz;
  v_people  jsonb;
  v_events  jsonb;
  v_pair    public.room_pairs%rowtype;
  v_sprint  public.room_sprints%rowtype;
begin
  select x.* into r from public.study_rooms x where x.id = private.seat_of(v_user);
  if not found then
    return null;
  end if;
  v_private := r.privacy = 'private';
  v_host := coalesce(r.owner_id = v_user, false);
  v_from := private.day_start(v_user);

  select jsonb_agg(jsonb_build_object(
      'id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar, 'named', v.named,
      'subject', case when v.subject then coalesce(left(s.name, 60), m.subject) end,
      'note', case when v.subject then m.note end, 'joinedAt', m.joined_at,
      -- Without the right to see the clock, only what they do, for as long as this answer is fresh.
      'own', case when v.clock or o.own is null then o.own
        else jsonb_build_object('phase', o.own -> 'phase', 'until', now() + interval '5 minutes') end,
      'todaySeconds', case when v.clock then private.seconds_in(private.studied_now(m.user_id, private.day_start(m.user_id))) end,
      'streak', case when v.streak then (
        select jsonb_build_object('days', u.current_streak, 'done', exists (
          select 1 from public.study_days d where d.user_id = u.user_id and d.day = private.user_today(u.user_id) and d.status = 'completed'))
        from public.user_streaks u where u.user_id = m.user_id) end,
      'badges', case when v.streak then private.room_badges(m.user_id) else '[]'::jsonb end,
      'cheers', (select count(*) from public.room_events e where e.target_id = m.user_id and e.room_id = r.id
                   and e.kind in ('clap', 'fire', 'strong', 'wave') and e.created_at > now() - interval '3 hours'),
      'friend', case when m.user_id = v_user or v.blocked then null when v.mates then 'friends' else (
        select case when f.requester_id = v_user then 'asked' else 'asking' end from public.friendships f
        where f.status = 'pending' and (f.requester_id, f.addressee_id) in ((v_user, m.user_id), (m.user_id, v_user))) end,
      'canCheer', v.cheer and r.reactions, 'canAsk', v.ask, 'blocked', v.blocked,
      'pairWith', (
        select case when p.requester_id = m.user_id then p.addressee_id else p.requester_id end from public.room_pairs p
        where p.status = 'accepted' and p.accepted_at > now() - interval '12 hours' and m.user_id in (p.requester_id, p.addressee_id)
          and private.seat_of(case when p.requester_id = m.user_id then p.addressee_id else p.requester_id end) = r.id
        order by p.accepted_at desc limit 1),
      'daysTogether', case when m.user_id = v_user or not v.named then 0 else coalesce(d.days, 0) end)
      order by m.joined_at, m.user_id)
  into v_people
  from public.study_room_members m
  cross join lateral private.view_of(v_user, m.user_id, v_private) v
  left join public.study_sessions ss on ss.user_id = m.user_id and ss.ended_at is null and ss.started_at > now() - interval '12 hours'
  left join public.subjects s on s.id = ss.subject_id
  cross join lateral (select private.session_now(ss) as own) o
  -- The days of the last 30 on which the two of them studied in the same room at the same time.
  left join (
    select b.user_id, count(distinct a.started_at::date) as days from public.study_spans a
    join public.study_spans b on b.room_id = a.room_id and b.started_at::date = a.started_at::date and b.user_id <> a.user_id and b.started_at < a.ended_at and a.started_at < b.ended_at
      and b.ended_at > now() - interval '30 days'
    where a.user_id = v_user and a.ended_at > now() - interval '30 days'
    group by b.user_id
  ) d on d.user_id = m.user_id
  where m.room_id = r.id and private.seat_taken(m);

  with recent as materialized (
    select x.* from public.room_events x where x.room_id = r.id and x.created_at > now() - interval '1 hour'
    order by x.target_id is not distinct from v_user desc, x.id desc limit 60
  ), seen as materialized (
    select w.id, v.* from (select actor_id as id from recent union select target_id from recent where target_id is not null) w
    cross join lateral private.view_of(v_user, w.id, v_private) v
  )
  select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'at', e.created_at,
      'value', case when e.kind = 'focus' and not a.clock then null else e.value end,
      'actor', jsonb_build_object('id', e.actor_id, 'name', a.name),
      'target', case when e.target_id is not null then jsonb_build_object('id', e.target_id, 'name', t.name) end) order by e.id)
  into v_events
  from recent e
  join seen a on a.id = e.actor_id
  left join seen t on t.id = e.target_id
  where not a.blocked and not coalesce(t.blocked, false)
    and (e.kind <> 'nudge' or v_user in (e.actor_id, e.target_id))
    and (e.kind <> 'done' or a.clock) and (e.kind <> 'day' or a.streak);

  select p.* into v_pair from public.room_pairs p
  where p.status = 'accepted' and p.accepted_at > now() - interval '12 hours' and v_user in (p.requester_id, p.addressee_id)
  order by p.accepted_at desc limit 1;
  select x.* into v_sprint from public.room_sprints x
  where x.room_id = r.id and x.ends_at > now() - interval '10 minutes' order by x.starts_at desc limit 1;

  return jsonb_build_object(
    'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity, 'ownerId', r.owner_id,
    'inviteCode', case when r.invites_by = 'everyone' or v_host then r.invite_code end,
    'rules', jsonb_build_object('locked', r.locked, 'reactions', r.reactions, 'timerBy', r.timer_by, 'invitesBy', r.invites_by),
    'timer', private.room_timer(r), 'now', now(), 'members', v_people, 'events', coalesce(v_events, '[]'::jsonb),
    'today', private.room_seconds(r.id, v_from),
    'pair', case when v_pair.id is not null then (
      select jsonb_build_object('id', v_pair.id, 'with', o.id, 'seconds', private.seconds_in(
        private.studied_now(v_user, v_pair.accepted_at) * private.studied_now(o.id, v_pair.accepted_at)))
      from (select case when v_pair.requester_id = v_user then v_pair.addressee_id else v_pair.requester_id end as id) o
      where private.seat_of(o.id) = r.id) end,
    'pairAsks', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'from', p.requester_id) order by p.created_at) from public.room_pairs p
      where p.addressee_id = v_user and p.status = 'pending' and p.created_at > now() - interval '10 minutes'
        and private.seat_of(p.requester_id) = r.id), '[]'::jsonb),
    'pairAsked', coalesce((
      select jsonb_agg(p.addressee_id) from public.room_pairs p
      where p.requester_id = v_user and p.status in ('pending', 'declined') and p.created_at > now() - interval '10 minutes'), '[]'::jsonb),
    'sprint', case when v_sprint.id is not null then jsonb_build_object(
      'id', v_sprint.id, 'minutes', v_sprint.minutes, 'startsAt', v_sprint.starts_at, 'endsAt', v_sprint.ends_at,
      'finished', v_sprint.finished_at is not null,
      'people', (select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', v.name, 'avatarUrl', v.avatar, 'madeIt', p.made_it) order by v.name, p.user_id)
                 from public.room_sprint_people p cross join lateral private.view_of(v_user, p.user_id, v_private) v where p.sprint_id = v_sprint.id)) end,
    -- What the caller's next badges are counted from.
    'mine', (select jsonb_build_object(
      'streak', coalesce((select u.longest_streak from public.user_streaks u where u.user_id = v_user), 0),
      'hours', coalesce((select sum(d.study_seconds) / 3600 from public.study_days d where d.user_id = v_user), 0),
      'sprints', (select count(*) from public.room_sprint_people p where p.user_id = v_user and p.made_it))));
end;
$$;

create or replace function public.list_study_rooms()
returns jsonb
language sql
stable
security definer
set search_path = ''
set jit = off
as $$
  select jsonb_build_object('now', now(), 'rooms', coalesce(jsonb_agg(x.room order by x.mine_first desc, x.seated desc, x.known desc, x.created_at desc), '[]'::jsonb))
  from (
    select r.created_at, coalesce(c.seated, 0) as seated, k.known, r.privacy = 'private' as mine_first,
      jsonb_build_object(
        'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity,
        'timer', private.room_timer(r), 'mine', coalesce(r.owner_id = (select auth.uid()), false), 'hall', r.owner_id is null, 'known', k.known,
        'locked', r.locked and not k.known, 'focusing', coalesce(c.focusing, 0),
        'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb)) as room
    from public.study_rooms r
    cross join lateral (
      select coalesce(r.owner_id = (select auth.uid()), false) or private.knows_study_room(r.id) as known
    ) k
    left join lateral (
      select count(*) as seated,
        count(*) filter (where exists (select 1 from public.study_sessions s where s.user_id = m.user_id and s.ended_at is null
                                         and private.session_now(s) ->> 'phase' = 'focus')) as focusing,
        jsonb_path_query_array(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar)
          order by m.joined_at, m.user_id), '$[0 to 7]') as faces
      from public.study_room_members m
      cross join lateral private.view_of((select auth.uid()), m.user_id, r.privacy = 'private') v
      where m.room_id = r.id and private.seat_taken(m)
    ) c on true
    where (select auth.uid()) is not null and (r.privacy = 'public' or k.known)
      and (r.owner_id is null or not private.is_blocked((select auth.uid()), r.owner_id))
      and not exists (select 1 from public.study_room_members m where m.room_id = r.id and m.user_id = (select auth.uid()) and m.removed_at is not null)
    order by r.privacy = 'private' desc, coalesce(c.seated, 0) desc, k.known desc, r.created_at desc
    limit 60
  ) x;
$$;

create or replace function public.list_study_mates()
returns jsonb
language sql
stable
security definer
set search_path = ''
set jit = off
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'name', x.display_name, 'avatarUrl', x.avatar_url, 'state', x.state,
      'subject', x.subject, 'minutesToday', x.minutes, 'inRoom', x.room_id is not null,
      'roomId', case when x.open_to_me then x.room_id end,
      'roomName', case when x.open_to_me then x.room_name end)
    order by array_position(array['studying', 'break', 'away'], x.state), x.display_name, x.id), '[]'::jsonb)
  from (
    select p.id, p.display_name, p.avatar_url, r.id as room_id, r.name as room_name,
      r.privacy = 'public' or private.knows_study_room(r.id) as open_to_me,
      case when v.subject then left(s.name, 60) end as subject,
      case when v.clock and v.elsewhere then (select coalesce(sum(d.focus_seconds), 0) / 60 from public.study_sessions d
       where d.user_id = p.id and d.local_date = private.user_today(p.id)) end as minutes,
      case
        when ss.id is not null then case when ss.paused_at is null then 'studying' else 'break' end
        -- A study hall has no timer: whoever runs none of their own there is just around.
        when r.id is null or r.owner_id is null then 'away'
        when r.timer_started_at is not null and r.timer_paused_at is null
          and (select t.phase from private.room_phase(r) t) = 'break' then 'break'
        else 'studying'
      end as state
    from public.friendships f
    join public.profiles p
      on p.id = case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end
    cross join lateral private.view_of((select auth.uid()), p.id, false) v
    -- Someone who doesn't show their mates what they do is simply away.
    left join public.study_sessions ss on ss.user_id = p.id and ss.ended_at is null
      and ss.started_at > now() - interval '12 hours' and v.elsewhere
    left join public.subjects s on s.id = ss.subject_id
    left join public.study_room_members m on m.user_id = p.id and private.seat_taken(m) and v.elsewhere
    left join public.study_rooms r on r.id = m.room_id
    where f.status = 'accepted' and (select auth.uid()) in (f.requester_id, f.addressee_id)
  ) x;
$$;

create or replace function public.study_room_invite(p_invite_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
set jit = off
as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'privacy', r.privacy, 'capacity', r.capacity, 'timer', private.room_timer(r), 'now', now(),
    'mine', coalesce(r.owner_id = (select auth.uid()), false), 'seated', private.in_study_room(r.id),
    'locked', r.locked and not k.known, 'host', h.name,
    'count', coalesce(c.seated, 0), 'faces', coalesce(c.faces, '[]'::jsonb))
  from public.study_rooms r
  cross join lateral (select coalesce(r.owner_id = (select auth.uid()), false) or private.knows_study_room(r.id) as known) k
  -- Whoever holds the code was let in on the room, so they see its people as those inside a private one do.
  left join lateral private.view_of((select auth.uid()), r.owner_id, r.privacy = 'private') h on true
  left join lateral (
    select count(*) as seated,
      jsonb_path_query_array(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', v.name, 'avatarUrl', v.avatar)
        order by m.joined_at, m.user_id), '$[0 to 7]') as faces
    from public.study_room_members m
    cross join lateral private.view_of((select auth.uid()), m.user_id, r.privacy = 'private') v
    where m.room_id = r.id and private.seat_taken(m)
  ) c on true
  where (select auth.uid()) is not null and r.invite_code = lower(trim(p_invite_code))
    and (r.owner_id is null or not private.is_blocked((select auth.uid()), r.owner_id))
    and not exists (select 1 from public.study_room_members m where m.room_id = r.id and m.user_id = (select auth.uid()) and m.removed_at is not null);
$$;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
alter table public.room_privacy       enable row level security;
alter table public.user_blocks        enable row level security;
alter table public.room_events        enable row level security;
alter table public.room_pairs         enable row level security;
alter table public.room_sprints       enable row level security;
alter table public.room_sprint_people enable row level security;

revoke all on public.room_privacy, public.user_blocks, public.room_events, public.room_pairs, public.room_sprints, public.room_sprint_people
  from anon, authenticated;
grant all on public.room_privacy, public.user_blocks, public.room_events, public.room_pairs, public.room_sprints, public.room_sprint_people
  to service_role;

create policy "Room privacy: own" on public.room_privacy for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.room_privacy to authenticated;
create policy "Blocks: read own" on public.user_blocks for select to authenticated using (blocker_id = (select auth.uid()));
grant select on public.user_blocks to authenticated;

-- Room mates used to read each other's rows here, subject and note included. my_study_room() shows what they may see.
drop policy "Room members: read own and room mates" on public.study_room_members;
create policy "Room members: read own" on public.study_room_members for select to authenticated using (user_id = (select auth.uid()));
-- The code goes only to those who may invite, by my_study_room().
revoke select on public.study_rooms from authenticated;
grant select (id, owner_id, name, privacy, capacity, focus_minutes, break_minutes, timer_phase, timer_round, timer_started_at,
  timer_paused_at, timer_version, created_at, updated_at, locked, reactions, timer_by, invites_by) on public.study_rooms to authenticated;

revoke execute on function
  private.are_mates(uuid, uuid), private.is_blocked(uuid, uuid), private.allows(text, boolean, boolean), private.view_of(uuid, uuid, boolean),
  private.seat_of(uuid), private.tell_moment(), private.note_moment(uuid, text, integer), private.note_day(), private.settle_focus(uuid),
  private.seconds_in(tstzmultirange), private.day_start(uuid), private.studied_now(uuid, timestamptz), private.room_seconds(uuid, timestamptz),
  private.room_badges(uuid), private.end_pairs(uuid), private.start_pair(uuid, uuid), private.require_host(uuid), private.put_out(uuid, uuid),
  private.tell_privacy(), private.check_friend_request(), private.tell_friend_seats()
from public;
revoke execute on function
  public.room_signal(text, uuid), public.ask_pair(uuid), public.answer_pair(uuid, boolean), public.end_pair(), public.start_sprint(integer),
  public.join_sprint(uuid), public.finish_sprint(uuid), public.set_room_rules(uuid, boolean, boolean, text, text), public.renew_room_code(uuid),
  public.remove_from_room(uuid, uuid), public.let_back_in(uuid, uuid), public.list_removed(uuid), public.hand_over_room(uuid, uuid),
  public.block_user(uuid), public.unblock_user(uuid), public.sent_friend_requests()
from public, anon;
grant execute on function
  public.room_signal(text, uuid), public.ask_pair(uuid), public.answer_pair(uuid, boolean), public.end_pair(), public.start_sprint(integer),
  public.join_sprint(uuid), public.finish_sprint(uuid), public.set_room_rules(uuid, boolean, boolean, text, text), public.renew_room_code(uuid),
  public.remove_from_room(uuid, uuid), public.let_back_in(uuid, uuid), public.list_removed(uuid), public.hand_over_room(uuid, uuid),
  public.block_user(uuid), public.unblock_user(uuid), public.sent_friend_requests()
to authenticated;
