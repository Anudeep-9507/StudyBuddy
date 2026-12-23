-- Temporary email addresses can't create an account or be switched to.
\set ON_ERROR_STOP on
begin;
insert into private.temporary_email_domains values ('mailinator.com');

do $$
declare v_id uuid;
begin
  assert public.is_temporary_email('a@mailinator.com'), 'listed domain';
  assert public.is_temporary_email('A@Inbox.MAILINATOR.com '), 'subdomain, capitals and spaces';
  assert not public.is_temporary_email('a@gmail.com'), 'normal domain';
  assert not public.is_temporary_email('a@notmailinator.com'), 'only looks similar';
  assert not public.is_temporary_email(null), 'no email';

  begin
    insert into auth.users (email) values ('a@mailinator.com');
    raise exception 'sign-up with a temporary email went through';
  exception when check_violation then null;
  end;

  insert into auth.users (email) values ('real@gmail.com') returning id into v_id;
  begin
    update auth.users set email_change = 'a@mailinator.com' where id = v_id;
    raise exception 'change to a temporary email went through';
  exception when check_violation then null;
  end;
  update auth.users set raw_user_meta_data = '{"a":1}' where id = v_id;
end;
$$;

set local role anon;
select public.is_temporary_email('a@mailinator.com') as anon_can_ask;
do $$
begin
  perform 1 from private.temporary_email_domains;
  raise exception 'anon can read the list';
exception when insufficient_privilege then null;
end;
$$;
rollback;
\echo 'temporary email checks passed'
