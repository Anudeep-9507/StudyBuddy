-- Feedback can carry who sent it, only when they tick "Share my profile" (Anudeep, 2026-12-27). Without the tick nothing
-- changes: no account is stored. When an account is deleted, its feedback stays and stops pointing at anyone.

alter table public.feedback add column shared_by uuid references public.profiles (id) on delete set null;
create index feedback_shared_by_idx on public.feedback (shared_by) where shared_by is not null;
comment on table public.feedback is 'What students tell us. Anonymous unless they ticked "Share my profile": never fill shared_by otherwise, and never add an exact time.';

-- One function with a new last argument, so the app from before this migration keeps working.
drop function public.send_feedback(text, text, text);
create function public.send_feedback(p_kind text, p_place text, p_comment text default null, p_share boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Log in to send feedback.' using errcode = '42501';
  end if;
  if (select count(*) from public.feedback where sent_on = (now() at time zone 'utc')::date) >= 500 then
    raise exception 'Too much feedback today.' using errcode = '54000';
  end if;
  insert into public.feedback (kind, place, comment, shared_by)
  values (p_kind, p_place, nullif(btrim(p_comment), ''), case when p_share then auth.uid() end);
end;
$$;
revoke execute on function public.send_feedback(text, text, text, boolean) from public, anon;
grant execute on function public.send_feedback(text, text, text, boolean) to authenticated;

-- For the owner, in Supabase: feedback with the name and email of those who shared them. Closed to the app.
create view public.feedback_inbox with (security_invoker = true) as
  select f.sent_on, f.kind, f.place, f.comment, p.display_name as name, u.email::text as email
  from public.feedback f
  left join public.profiles p on p.id = f.shared_by
  left join auth.users u on u.id = f.shared_by
  order by f.sent_on desc;
revoke all on public.feedback_inbox from public, anon, authenticated;
