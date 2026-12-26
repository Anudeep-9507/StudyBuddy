-- A display name for study rooms (Anudeep). Empty means the first name of the account, as before. Everything rooms show goes
-- through private.view_of(), so it shows at every desk, in the news, on cheers, requests and invites. The list of study mates
-- keeps the name of the account: friends know each other by it. The app from before this migration keeps working.

alter table public.room_privacy add column room_name text
  check (char_length(room_name) between 1 and 24 and room_name = btrim(room_name)
    -- No line breaks, nothing invisible, and nothing that turns the text around it.
    and room_name !~ '[[:cntrl:]\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]');

create or replace function private.view_of(p_viewer uuid, p_person uuid, p_private boolean)
returns table (blocked boolean, mates boolean, named boolean, name text, avatar text, subject boolean, clock boolean, streak boolean,
               cheer boolean, ask boolean, elsewhere boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- New: the name they picked for rooms goes before their first name.
  return query select b.x, m.x, n.x,
    case when n.x then coalesce(v.room_name, split_part(trim(p.display_name), ' ', 1)) else 'Someone' end,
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
