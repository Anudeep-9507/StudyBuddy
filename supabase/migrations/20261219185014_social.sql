-- StudyBuddy: friends, small study groups and shared status.
--
-- Privacy model: friends and group mates see each other's profile basics
-- and one shared_status row (what they are studying, today's minutes
-- against their goal). They never see each other's syllabus, revisions,
-- plan or sessions. No feeds, likes, comments or rankings.

-- ---------------------------------------------------------------------------
-- friendships: a request from requester to addressee, accepted by the
-- addressee. Declining, cancelling and unfriending delete the row.
-- ---------------------------------------------------------------------------
create table public.friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null default auth.uid()
                  references public.profiles (id) on delete cascade,
  addressee_id  uuid not null references public.profiles (id) on delete cascade,
  status        text not null default 'pending'
                  check (status in ('pending', 'accepted')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  check (requester_id <> addressee_id)
);

-- One friendship per pair, whichever side asked.
create unique index friendships_pair_idx on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);
create index friendships_requester_idx on public.friendships (requester_id);

create or replace function private.set_friendship_responded()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'accepted' and old.status = 'pending' then
    new.responded_at := now();
  end if;
  return new;
end;
$$;

create trigger friendships_responded
  before update of status on public.friendships
  for each row execute function private.set_friendship_responded();

-- ---------------------------------------------------------------------------
-- study_groups and group_members. Small by design (max_members <= 12).
-- People join with the invite code through join_group().
-- ---------------------------------------------------------------------------
create table public.study_groups (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null check (char_length(trim(name)) between 1 and 60),
  owner_id                  uuid not null default auth.uid()
                              references public.profiles (id) on delete cascade,
  invite_code               text not null unique
                              default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  daily_commitment_minutes  integer not null default 120
                              check (daily_commitment_minutes between 0 and 1440),
  max_members               smallint not null default 8 check (max_members between 2 and 12),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index study_groups_owner_idx on public.study_groups (owner_id);

create table public.group_members (
  group_id   uuid not null references public.study_groups (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       text not null default 'member' check (role in ('owner', 'member')),
  joined_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_idx on public.group_members (user_id);

create trigger study_groups_updated_at before update on public.study_groups
  for each row execute function private.set_updated_at();

-- The creator becomes the owner member.
create or replace function private.add_group_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

revoke execute on function private.add_group_owner() from public;

create trigger study_groups_add_owner
  after insert on public.study_groups
  for each row execute function private.add_group_owner();

-- ---------------------------------------------------------------------------
-- shared_status: the one row a user shares with friends and group mates.
-- Written by its owner; read in realtime by the people who can see it.
-- ---------------------------------------------------------------------------
create table public.shared_status (
  user_id        uuid primary key default auth.uid()
                   references public.profiles (id) on delete cascade,
  presence       text not null default 'away'
                   check (presence in ('studying', 'break', 'done', 'away')),
  activity       text check (char_length(activity) <= 120),
  status_date    date not null default current_date,
  today_minutes  integer not null default 0 check (today_minutes between 0 and 1440),
  goal_minutes   integer not null default 0 check (goal_minutes between 0 and 1440),
  updated_at     timestamptz not null default now()
);

create trigger shared_status_updated_at before update on public.shared_status
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Membership helpers. SECURITY DEFINER so policies on group_members and
-- friendships don't recurse. Each one only answers about the calling user.
-- ---------------------------------------------------------------------------
create or replace function private.is_group_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = (select auth.uid())
  );
$$;

create or replace function private.is_group_owner(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_groups
    where id = p_group and owner_id = (select auth.uid())
  );
$$;

-- True when the caller and p_other are accepted friends or share a group.
create or replace function private.is_connected(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = (select auth.uid()) and f.addressee_id = p_other)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = p_other))
  ) or exists (
    select 1
    from public.group_members me
    join public.group_members them on them.group_id = me.group_id
    where me.user_id = (select auth.uid()) and them.user_id = p_other
  );
$$;

-- Pending requests in either direction, so both sides can see who asked.
create or replace function private.has_friend_request(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'pending'
      and ((f.requester_id = (select auth.uid()) and f.addressee_id = p_other)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = p_other))
  );
$$;

revoke execute on function private.is_group_member(uuid), private.is_group_owner(uuid),
  private.is_connected(uuid), private.has_friend_request(uuid) from public;
grant execute on function private.is_group_member(uuid), private.is_group_owner(uuid),
  private.is_connected(uuid), private.has_friend_request(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Finds one person by exact username, to send a friend request. Exact
-- match only, so the directory can't be listed.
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
    and p.username = lower(trim(p_username));
$$;

-- Joins a group with its invite code. Returns the group id.
create or replace function public.join_group(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_group public.study_groups%rowtype;
  v_count integer;
begin
  if v_user is null then
    raise exception 'Sign in to join a group.' using errcode = '42501';
  end if;

  select * into v_group from public.study_groups
  where invite_code = trim(p_invite_code)
  for update;
  if not found then
    raise exception 'That invite code does not match a group. Check it and try again.'
      using errcode = 'P0002';
  end if;

  if exists (select 1 from public.group_members
             where group_id = v_group.id and user_id = v_user) then
    return v_group.id;
  end if;

  select count(*) into v_count from public.group_members where group_id = v_group.id;
  if v_count >= v_group.max_members then
    raise exception 'This group is full. Ask the owner to make room.'
      using errcode = '23514';
  end if;

  insert into public.group_members (group_id, user_id) values (v_group.id, v_user);
  return v_group.id;
end;
$$;

revoke execute on function public.find_profile_by_username(text), public.join_group(text)
  from public, anon;
grant execute on function public.find_profile_by_username(text), public.join_group(text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.friendships   enable row level security;
alter table public.study_groups  enable row level security;
alter table public.group_members enable row level security;
alter table public.shared_status enable row level security;

-- Profiles: friends, group mates and people in a pending request can read.
create policy "Profiles: read connected"
  on public.profiles for select to authenticated
  using (private.is_connected(id) or private.has_friend_request(id));

-- Friendships
create policy "Friendships: read own"
  on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

create policy "Friendships: send request"
  on public.friendships for insert to authenticated
  with check (requester_id = (select auth.uid()) and status = 'pending');

create policy "Friendships: accept request"
  on public.friendships for update to authenticated
  using (addressee_id = (select auth.uid()) and status = 'pending')
  with check (addressee_id = (select auth.uid()) and status = 'accepted');

create policy "Friendships: remove"
  on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- Only status can change on an existing friendship.
revoke update on public.friendships from authenticated;
grant update (status) on public.friendships to authenticated;

-- Groups
create policy "Groups: members read"
  on public.study_groups for select to authenticated
  using (private.is_group_member(id));

create policy "Groups: create"
  on public.study_groups for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Groups: owner updates"
  on public.study_groups for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Groups: owner deletes"
  on public.study_groups for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Members: members see each other; you can leave, the owner can remove.
-- Joining goes through join_group(), so there is no insert policy.
create policy "Group members: members read"
  on public.group_members for select to authenticated
  using (private.is_group_member(group_id));

create policy "Group members: leave or remove"
  on public.group_members for delete to authenticated
  using (
    (user_id = (select auth.uid()) and role <> 'owner')
    or (role <> 'owner' and private.is_group_owner(group_id))
  );

revoke insert, update on public.group_members from authenticated;

-- Shared status
create policy "Shared status: owner writes"
  on public.shared_status for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Shared status: connected read"
  on public.shared_status for select to authenticated
  using (private.is_connected(user_id));

revoke all on public.friendships, public.study_groups, public.group_members,
  public.shared_status from anon;

-- Realtime: friends' status changes and group membership changes.
-- Presence (who is online right now) uses Realtime channels, not tables.
alter publication supabase_realtime add table public.shared_status, public.group_members;
