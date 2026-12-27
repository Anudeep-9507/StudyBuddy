-- Feedback from the tab on the right edge of the app (Anudeep, 2026-12-27). It says "Your profile isn't shared. Only your
-- feedback is", so no row says who sent it: there is no account, name or address, and only the day, because an exact time
-- could be matched with someone's activity. Nobody can read or change it through the app; the owner reads it in Supabase.

create table public.feedback (
  id      uuid primary key default gen_random_uuid(),
  sent_on date not null default (now() at time zone 'utc')::date,
  kind    text not null check (kind in ('problem', 'idea', 'praise', 'other')),
  place   text not null check (place in ('app', 'today', 'syllabus', 'revision', 'calendar', 'rooms', 'analysis', 'tests', 'settings')),
  comment text check (char_length(comment) between 1 and 1000)
);
create index feedback_sent_on_idx on public.feedback (sent_on);
comment on table public.feedback is 'What students tell us. Anonymous on purpose: never add who sent it or an exact time.';

alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;

-- Only someone logged in can send. The limit is for everyone together: one per person would have to remember who sent what.
create function public.send_feedback(p_kind text, p_place text, p_comment text default null)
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
  insert into public.feedback (kind, place, comment) values (p_kind, p_place, nullif(btrim(p_comment), ''));
end;
$$;
revoke execute on function public.send_feedback(text, text, text) from public, anon;
grant execute on function public.send_feedback(text, text, text) to authenticated;
