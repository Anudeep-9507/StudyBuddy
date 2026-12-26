-- Everyone has a username from the start, made from their first name and four digits ("maya4821"), so friends can find
-- them without setting anything up. They can change it whenever they like.

create function private.new_username(p_name text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_words text[];
  v_base  text;
  v_try   text;
begin
  -- Accents come off their letters; what isn't a to z or a digit then separates words.
  v_words := regexp_split_to_array(
    regexp_replace(lower(normalize(coalesce(p_name, ''), nfkd)), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+');
  -- The first word long enough to be a name: "Dr", an initial or another script isn't.
  select w into v_base from unnest(v_words) with ordinality as t(w, n) where char_length(w) >= 3 order by n limit 1;
  v_base := left(coalesce(v_base, 'student'), 16);

  for v_length in 4..7 loop
    for v_attempt in 1..5 loop
      v_try := v_base || lpad(floor(random() * 10 ^ v_length)::bigint::text, v_length, '0');
      if not exists (select 1 from public.profiles p where p.username = v_try) then
        return v_try;
      end if;
    end loop;
  end loop;
  return v_base || lpad(floor(random() * 10 ^ 8)::bigint::text, 8, '0');
end;
$$;

revoke execute on function private.new_username(text) from public;

-- As before, with a username.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_tz   text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  v_name := left(coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  ), 60);

  begin
    perform now() at time zone v_tz;
  exception when invalid_parameter_value then
    v_tz := 'UTC';
  end;

  -- Someone else can take the same username in the same moment; then another one is made.
  for v_attempt in 1..5 loop
    begin
      insert into public.profiles (id, display_name, timezone, username)
      values (new.id, v_name, v_tz, private.new_username(v_name));
      return new;
    exception when unique_violation then
      if v_attempt = 5 then
        raise;
      end if;
    end;
  end loop;
  return new;
end;
$$;

-- Accounts from before this. One at a time, so each sees the ones already given.
do $$
declare
  v_profile record;
begin
  for v_profile in select id, display_name from public.profiles where username is null loop
    update public.profiles set username = private.new_username(v_profile.display_name) where id = v_profile.id;
  end loop;
end;
$$;

alter table public.profiles alter column username set not null;
