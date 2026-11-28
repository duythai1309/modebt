-- Advisor fixes: pin search_path on the trigger function; owns_shop is only needed by signed-in users (RLS policies).
alter function public.entries_guard() set search_path = public;
revoke execute on function public.owns_shop(uuid) from public, anon;
grant execute on function public.owns_shop(uuid) to authenticated;
