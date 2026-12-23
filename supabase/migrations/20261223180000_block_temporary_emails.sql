-- Temporary (disposable) email addresses can't be used for an account.
--
-- The sign-up page asks is_temporary_email() first, to show a clear message.
-- The triggers on auth.users are what enforces it: the publishable key is
-- public, so anyone can call Supabase Auth without going through the page.
--
-- The list is a public one, updated daily:
-- https://github.com/disposable/disposable-email-domains

create table private.temporary_email_domains (
  domain text primary key
);
alter table private.temporary_email_domains enable row level security;

-- True for a listed domain and for anything under it (x.mailinator.com).
create or replace function public.is_temporary_email(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with parts as (
    select string_to_array(rtrim(lower(trim(substring(p_email from '[^@]*$'))), '.'), '.') as labels
  )
  select exists (
    select 1
    from parts, generate_series(1, least(cardinality(labels), 10) - 1) as i
    join private.temporary_email_domains d
      on d.domain = array_to_string((select labels from parts)[i:], '.')
  );
$$;

revoke execute on function public.is_temporary_email(text) from public;
grant execute on function public.is_temporary_email(text) to anon, authenticated;

create or replace function private.refuse_temporary_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_temporary_email(new.email)
     or (tg_op = 'UPDATE' and public.is_temporary_email(new.email_change)) then
    raise exception 'Temporary email addresses are not allowed.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.refuse_temporary_email() from public;

create trigger refuse_temporary_email_on_signup
  before insert on auth.users
  for each row execute function private.refuse_temporary_email();

-- Only when the address changes, so nobody is locked out by a later list.
create trigger refuse_temporary_email_on_change
  before update on auth.users
  for each row
  when (new.email is distinct from old.email or new.email_change is distinct from old.email_change)
  execute function private.refuse_temporary_email();

-- Replaces the list with today's. Returns how many domains it holds.
create or replace function private.refresh_temporary_email_domains()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_status integer;
  v_body   text;
  v_new    text[];
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '30000');
  select r.status, r.content into v_status, v_body
  from extensions.http_get(
    'https://raw.githubusercontent.com/disposable/disposable-email-domains/master/domains.txt') r;

  -- The public list also names some real colleges and two Indian providers.
  -- Students use those, so school and government domains are never blocked.
  select array_agg(distinct d) into v_new
  from regexp_split_to_table(lower(v_body), '\s+') as d
  where d ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'
    and d !~ '\.(edu|gov|(ac|edu|gov)\.[a-z]{2})$'
    and d <> all (array[
      'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
      'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'ymail.com', 'icloud.com', 'me.com',
      'privaterelay.appleid.com', 'proton.me', 'protonmail.com', 'zoho.com', 'zohomail.in',
      'rediffmail.com', 'aol.com', 'sify.com', 'airtelmail.in']);

  -- A broken or cut-off download must not empty the list.
  if v_status is distinct from 200 or coalesce(cardinality(v_new), 0) < 10000 then
    raise exception 'Temporary email list not refreshed: status %, % domains',
      v_status, coalesce(cardinality(v_new), 0);
  end if;

  delete from private.temporary_email_domains where domain <> all (v_new);
  insert into private.temporary_email_domains (domain)
  select unnest(v_new) on conflict do nothing;
  return cardinality(v_new);
end;
$$;

revoke execute on function private.refresh_temporary_email_domains() from public;

-- Load the list now and every night. Skipped on a plain Postgres, which has
-- neither extension (supabase/tests/local).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'http')
     and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists http with schema extensions;
    create extension if not exists pg_cron;
    begin
      perform private.refresh_temporary_email_domains();
    exception when others then
      raise warning 'Temporary email list not loaded, the nightly job will try again: %', sqlerrm;
    end;
    perform cron.schedule('refresh-temporary-email-domains', '30 20 * * *',
      'select private.refresh_temporary_email_domains()');
  end if;
end;
$$;
