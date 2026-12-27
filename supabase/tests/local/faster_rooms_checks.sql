-- The faster helpers of 20261227205211 against the ones they replaced. Changes nothing (rolled back).
\set ON_ERROR_STOP on
begin;

-- session_now() as it was before.
create function pg_temp.old_session_now(s study_sessions)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$;

-- 3,000 made-up timers: running, paused, finished, long over, not begun, with odd and broken parts.
create temp table made as
select g, (jsonb_populate_record(null::public.study_sessions, jsonb_build_object(
  'id', gen_random_uuid(), 'technique', (array['custom', 'custom', 'custom', 'pomodoro', 'stopwatch'])[1 + floor(random() * 5)],
  'started_at', now() - random() * interval '6 hours' + (random() < .05)::int * interval '7 hours',
  'paused_at', case when random() < .15 then now() - random() * interval '20 minutes' end,
  'ended_at', case when random() < .05 then now() end,
  'paused_ms', case when random() < .4 then floor(random() * 5000000) else 0 end,
  'segments', (select coalesce(jsonb_agg((array[
      jsonb_build_object('kind', 'focus', 'minutes', floor(random() * 60)), jsonb_build_object('kind', 'focus', 'minutes', 25),
      jsonb_build_object('kind', 'break', 'minutes', round((random() * 20)::numeric, 2)), jsonb_build_object('kind', 'break', 'minutes', 5),
      jsonb_build_object('kind', 'pause', 'minutes', 10), jsonb_build_object('kind', 'focus', 'minutes', 'x'), jsonb_build_object('kind', 'focus', 'minutes', -3),
      '5'::jsonb, jsonb_build_object('kind', 'focus', 'minutes', 9999)])[1 + floor(random() * case when random() < .9 then 4 else 9 end)]), '[]'::jsonb)
    from generate_series(1, floor(random() * 7)::int + g * 0))))).*
from generate_series(1, 3000) g;

do $$
declare n int; kinds int;
begin
  select count(*) filter (where private.session_now(s) is distinct from pg_temp.old_session_now(s)), count(distinct private.session_now(s) ->> 'phase')
  into n, kinds
  from made m cross join lateral (select (jsonb_populate_record(null::public.study_sessions, to_jsonb(m) - 'g')).*) s;
  if n > 0 then raise exception 'session_now differs for % timers', n; end if;
  if kinds <> 2 then raise exception 'the made-up timers do not cover focus and breaks'; end if;
  raise notice 'ok: the same answer for 3000 timers';
end $$;

-- view_of(): every level, for a friend and a stranger, in a private and a public room, says what allows() says.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); lvl text; mates boolean; priv boolean; v record; n int := 0;
begin
  insert into auth.users(id, email, raw_user_meta_data) values (a, 'fr-a@example.com', '{"display_name":"Ann","timezone":"UTC"}'), (b, 'fr-b@example.com', '{"display_name":"Ben","timezone":"UTC"}');
  foreach mates in array array[false, true] loop
    if mates then insert into public.friendships(requester_id, addressee_id, status) values (a, b, 'accepted'); end if;
    foreach lvl in array array['everyone', 'known', 'friends', 'nobody'] loop
      begin
        insert into public.room_privacy(user_id, see_subject, see_time, see_streak, who_cheer, who_ask) values (b, lvl, lvl, lvl, lvl, lvl)
        on conflict (user_id) do update set see_subject = lvl, see_time = lvl, see_streak = lvl, who_cheer = lvl, who_ask = lvl;
      exception when check_violation then continue;
      end;
      foreach priv in array array[false, true] loop
        select * into v from private.view_of(a, b, priv);
        if (v.subject, v.clock, v.streak, v.cheer, v.ask) is distinct from
           (private.allows(lvl, mates, priv), private.allows(lvl, mates, priv), private.allows(lvl, mates, priv), private.allows(lvl, mates, priv), private.allows(lvl, mates, priv)) then raise exception 'view_of differs: % % %', lvl, mates, priv; end if;
        n := n + 1;
      end loop;
    end loop;
  end loop;
  insert into public.user_blocks(blocker_id, blocked_id, label) values (b, a, 'Ann');
  select * into v from private.view_of(a, b, true);
  if v.name <> 'Someone' or v.subject or v.clock or v.streak or v.cheer or v.ask or not v.blocked then raise exception 'a blocked person is shown'; end if;
  if n < 8 then raise exception 'only % cases ran', n; end if;
  raise notice 'ok: view_of keeps the privacy rules (% cases)', n;
end $$;
rollback;
