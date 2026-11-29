
-- Advisor: trigger function must not be callable over the API.
revoke all on function public.register_shop_owner() from public, anon, authenticated;
