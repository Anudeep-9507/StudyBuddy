-- Launch hardening (27 Dec 2026): what one account could write that spoiled things for everyone. The app itself never
-- writes any of this; it only reached the database through the public API with a student's own login.

-- ---------- Focus sessions ----------
-- Rooms work out who is seated from everyone's sessions. One session with an absurd pause made that sum overflow, and then
-- the room list and joining a room failed for every student.
alter table public.study_sessions
  add constraint study_sessions_times_check check (
    started_at >= '2020-01-01' and started_at < '2100-01-01'
    and (ended_at is null or ended_at < '2100-01-01')
    and (paused_at is null or (paused_at >= '2020-01-01' and paused_at < '2100-01-01'))
    and paused_ms <= 31536000000),
  add constraint study_sessions_segments_size check (
    case when jsonb_typeof(segments) = 'array' then jsonb_array_length(segments) <= 100 else true end
    and octet_length(segments::text) <= 10000);

-- A session in the future would hold a seat in a room for as long as it likes. A day of slack, for clocks that are off.
create function private.check_session_clock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_latest timestamptz := now() + interval '1 day';
begin
  -- Bounds first: past them the sum below could overflow. The table's own checks refuse those rows.
  if new.started_at < '2100-01-01' and new.started_at >= '2020-01-01' and new.paused_ms between 0 and 31536000000
     and (new.started_at + make_interval(secs => new.paused_ms / 1000.0) > v_latest
          or new.paused_at > v_latest or new.ended_at > v_latest)
     or new.started_at >= '2100-01-01' or new.started_at < '2020-01-01'
     or new.paused_ms not between 0 and 31536000000 then
    raise exception 'A focus session can''t have these times.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_session_clock() from public;
-- Triggers fire by name: "check" comes before "track", which counts with these times.
create trigger study_sessions_check_clock before insert or update of started_at, paused_at, paused_ms, ended_at on public.study_sessions
  for each row execute function private.check_session_clock();

alter table public.routines add constraint routines_blocks_size check (octet_length(blocks::text) <= 100000);

-- ---------- Pictures ----------
-- Other students' browsers load a profile picture. From any address, whoever owns that address would see their IP address.
alter table public.profiles drop constraint profiles_avatar_url_check,
  add constraint profiles_avatar_url_check check (
    avatar_url is null or (avatar_url ~ '^https://[a-z0-9-]+\.googleusercontent\.com/' and char_length(avatar_url) <= 500));

-- ---------- Rows per account ----------
-- Far above what anyone studies, and low enough that one account can't fill the database, which would stop it for everyone.
create function private.limit_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner text := tg_argv[1];
  v_over  boolean;
begin
  execute format(
    'select exists (select 1 from (select distinct a.%1$I as id from added a) o
       where (select count(*) from public.%2$I t where t.%1$I = o.id) > $1)', v_owner, tg_table_name)
  into v_over using tg_argv[0]::bigint;
  if v_over then
    raise exception 'You''ve reached the most this account can hold.' using errcode = '54000';
  end if;
  return null;
end;
$$;
revoke execute on function private.limit_rows() from public;

do $$
declare
  r record;
begin
  for r in select * from (values
    ('subjects', 'user_id', 200), ('chapters', 'user_id', 2000), ('topics', 'user_id', 5000), ('revisions', 'user_id', 30000),
    ('plan_items', 'user_id', 30000), ('study_sessions', 'user_id', 30000), ('tests', 'user_id', 3000),
    ('activity_log', 'user_id', 100000), ('daily_targets', 'user_id', 5000), ('study_groups', 'owner_id', 10),
    -- Requests sent and friends made that way: enough for a whole school year, too few to pester everyone.
    ('friendships', 'requester_id', 300)) as x(tab, owner, most)
  loop
    execute format('create trigger %I after insert on public.%I referencing new table as added
      for each statement execute function private.limit_rows(%s, %L)', r.tab || '_limit_rows', r.tab, r.most, r.owner);
  end loop;
end;
$$;

-- ---------- Rights nobody uses ----------
-- TRUNCATE ignores row security. The API has no way to send one, so this closes a door behind another door.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on public.subject_coverage, public.chapter_coverage, public.daily_progress from authenticated;
