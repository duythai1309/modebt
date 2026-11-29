-- INSERT ... RETURNING checks the SELECT policy before the AFTER trigger adds the owner membership,
-- so a brand-new shop was unreadable to its owner (GET /api/shop -> 403). The owner always reads their shop.
drop policy shop_read on public.shops;
create policy shop_read on public.shops for select to authenticated
 using (owner_id = (select auth.uid()) or public.is_shop_member(id));
