-- StudyBuddy: hosted Supabase projects can carry public.rls_auto_enable(), the event trigger function that turns
-- RLS on for new tables. It is security definer and was executable through the Data API. Event triggers don't
-- need that grant, so take it away. The function doesn't exist on a plain local database.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
