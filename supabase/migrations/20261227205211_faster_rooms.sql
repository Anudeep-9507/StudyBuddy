-- The room list and a full room are read again by everyone who has them open whenever somebody comes or goes. With
-- 150 people studying, two small helpers took most of that time. Both give the same answers as before
-- (supabase/tests/local/faster_rooms_checks.sql compares them with the old ones).

-- What a running timer says now. It laid out all focus, then all breaks, and looked for this moment in each; now it
-- walks through the parts once.
create or replace function private.session_now(s public.study_sessions)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_until timestamptz;
  v_end   timestamptz;
  v_zero  timestamptz;
  v_part  record;
  v_kind  text;
  v_since timestamptz;
  v_secs  numeric := 0;
  v_at    timestamptz;
begin
  if s.id is null or s.ended_at is not null then
    return null;
  end if;
  if s.paused_at is not null then
    v_until := private.pause_end(s);
    return case when v_until > now() then jsonb_build_object('phase', 'break', 'since', s.paused_at, 'until', v_until) end;
  end if;
  v_end := private.session_end(s);
  if v_end <= now() then
    return null;
  end if;
  -- Where the timer's zero would be if it had never been paused.
  v_zero := s.started_at + make_interval(secs => s.paused_ms / 1000.0);
  if s.technique <> 'stopwatch' then
    v_at := v_zero;
    for v_part in
      select x.part ->> 'kind' as kind, least((x.part ->> 'minutes')::numeric, 1440) * 60 as secs
      from jsonb_array_elements(s.segments) with ordinality as x(part, n)
      where case when jsonb_typeof(x.part) = 'object' and x.part ->> 'kind' in ('focus', 'break')
                      and jsonb_typeof(x.part -> 'minutes') = 'number'
                 then (x.part ->> 'minutes')::numeric > 0 else false end
      order by x.n
    loop
      -- Parts of one kind in a row are one stretch.
      if v_part.kind is distinct from v_kind then
        exit when v_at > now();
        v_kind := v_part.kind;
        v_since := v_at;
      end if;
      v_secs := v_secs + v_part.secs;
      v_at := v_zero + make_interval(secs => v_secs::double precision);
    end loop;
  end if;
  if v_kind is null then
    v_kind := 'focus';
    v_since := v_zero;
    v_at := v_end;
  end if;
  v_at := least(v_at, v_end);
  if v_since <= now() and now() < v_at then
    return jsonb_build_object('phase', v_kind, 'since', v_since, 'until', v_at);
  end if;
  return jsonb_build_object('phase', 'break', 'until', v_end);
end;
$$;

-- What one person may see of another. The same rules as private.allows(), written out, and one short look per table
-- instead of one long query: this runs for everyone on the list, twice.
create or replace function private.view_of(p_viewer uuid, p_person uuid, p_private boolean)
returns table (blocked boolean, mates boolean, named boolean, name text, avatar text, subject boolean, clock boolean, streak boolean, cheer boolean, ask boolean, elsewhere boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_name   text;
  v_avatar text;
  v_me     boolean := p_person = p_viewer;
  v        public.room_privacy%rowtype;
begin
  select p.display_name, p.avatar_url into v_name, v_avatar from public.profiles p where p.id = p_person;
  if not found then
    return;
  end if;
  select x.* into v from public.room_privacy x where x.user_id = p_person;
  v_me := coalesce(v_me, false);
  blocked := not v_me and (
    exists (select 1 from public.user_blocks k where k.blocker_id = p_viewer and k.blocked_id = p_person)
    or exists (select 1 from public.user_blocks k where k.blocker_id = p_person and k.blocked_id = p_viewer));
  mates := not v_me and not blocked and exists (select 1 from public.friendships f where f.status = 'accepted'
    and least(f.requester_id, f.addressee_id) = least(p_viewer, p_person) and greatest(f.requester_id, f.addressee_id) = greatest(p_viewer, p_person));
  named := v_me or not blocked and case coalesce(v.see_name, 'everyone') when 'everyone' then true when 'known' then mates or p_private when 'friends' then mates else false end;
  -- The name they picked for rooms goes before their first name.
  name := case when named then coalesce(v.room_name, split_part(trim(v_name), ' ', 1)) else 'Someone' end;
  avatar := case when named then v_avatar end;
  subject := v_me or not blocked and case coalesce(v.see_subject, 'known') when 'everyone' then true when 'known' then mates or p_private when 'friends' then mates else false end;
  clock := v_me or not blocked and case coalesce(v.see_time, 'everyone') when 'everyone' then true when 'known' then mates or p_private when 'friends' then mates else false end;
  streak := v_me or not blocked and case coalesce(v.see_streak, 'everyone') when 'everyone' then true when 'known' then mates or p_private when 'friends' then mates else false end;
  cheer := not v_me and not blocked and case coalesce(v.who_cheer, 'everyone') when 'everyone' then true when 'known' then mates or p_private when 'friends' then mates else false end;
  ask := not v_me and not blocked and case coalesce(v.who_ask, 'everyone') when 'everyone' then true when 'known' then mates or p_private when 'friends' then mates else false end;
  elsewhere := v_me or mates and coalesce(v.show_mates, true);
  return next;
end;
$$;

-- Who still has their seat. Unchanged, with private.has_left() written out.
create or replace function private.seat_taken(m public.study_room_members)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select m.left_at is null and case
    when m.last_seen_at > now() - interval '5 minutes' and (m.exiting_at is null or m.exiting_at > now() - interval '5 minutes') then true
    -- They closed StudyBuddy: out when the timer they left running is over.
    when m.exiting_at is not null then exists (
      select 1 from public.study_sessions s
      where s.user_id = m.user_id and s.ended_at is null and s.paused_at is null and private.session_end(s) > now())
    -- Quiet, without a goodbye.
    else exists (
      select 1 from public.study_sessions s
      where s.user_id = m.user_id and s.ended_at is null
        and case when s.paused_at is null then private.session_end(s) > now() - interval '15 minutes'
                 else private.pause_end(s) > now() - interval '5 minutes' end)
      or exists (
        select 1 from public.study_sessions s
        where s.user_id = m.user_id and s.local_date >= current_date - 2 and s.ended_at > now() - interval '15 minutes'
          -- Finishing it long after it ran out doesn't bring the seat back.
          and private.session_end(s) > now() - interval '15 minutes')
      or exists (
        select 1 from public.study_rooms r
        where r.id = m.room_id and private.round_end(r, m.last_seen_at) > now() - interval '5 minutes')
    end;
$function$;
