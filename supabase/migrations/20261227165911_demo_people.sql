-- Simulated people in The Common Room, for product videos (Anudeep, 27 Dec 2026). While an admin has this on, every browser
-- shows them, with a blue dot and a line that says they aren't real students. They exist only in the app
-- (src/lib/rooms/demo.ts): no accounts, no seats, and no part in any count. The database only keeps whether they show.
create table public.demo_people (
  only_row boolean primary key default true check (only_row),
  shown    boolean not null default false
);
comment on table public.demo_people is 'One row: whether the app shows simulated people in The Common Room.';
insert into public.demo_people default values;
alter table public.demo_people enable row level security;
revoke all on public.demo_people from public, anon, authenticated;
grant select on public.demo_people to authenticated;
create policy "Demo people: read" on public.demo_people for select to authenticated using (true);

create function public.admin_show_demo_people(p_shown boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_shown is null then
    raise exception 'Pick on or off.' using errcode = '22023';
  end if;
  update public.demo_people set shown = p_shown where shown <> p_shown;
  if found then
    perform private.log_admin(case when p_shown then 'demo-people-on' else 'demo-people-off' end);
    -- Open pages read the directory again, and this with it.
    perform private.tell_lobby();
  end if;
end;
$$;
revoke execute on function public.admin_show_demo_people(boolean) from public, anon;
grant execute on function public.admin_show_demo_people(boolean) to authenticated;
