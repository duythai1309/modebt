-- Pending review. Logical removal preserves the immutable ledger audit.
-- A voided agent entry can hide its newly-created party only when nothing else uses it.
create function public.undo_agent_new_party() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
  if not exists (
    select 1 from public.agent_actions a
    where a.shop_id=new.shop_id and a.used_at is not null
      and a.result->'entry'->>'id'=new.id::text
      and a.result->'party'->>'id'=new.customer_id::text
  ) then return new; end if;
  -- Insertions take FOR SHARE on this party via entry_role_guard.
  -- Serialize the emptiness check with other transactions inserting entries.
  perform 1 from public.customers where id=new.customer_id and shop_id=new.shop_id for update;
  if not exists (
    select 1 from public.entries e where e.shop_id=new.shop_id
      and e.customer_id=new.customer_id and e.id<>new.id
  ) and not exists (
    select 1 from public.promises p where p.shop_id=new.shop_id
      and p.customer_id=new.customer_id and p.id<>new.id
  ) and not exists (
    select 1 from public.reminders r where r.shop_id=new.shop_id and r.customer_id=new.customer_id
  ) and not exists (
    select 1 from public.share_links l where l.shop_id=new.shop_id and l.customer_id=new.customer_id
  ) then
    update public.customers set archived_at=now() where id=new.customer_id and shop_id=new.shop_id;
  end if;
  return new;
end $$;
create trigger undo_agent_new_party after update of voided_at on public.entries
for each row when(old.voided_at is null and new.voided_at is not null)
execute function public.undo_agent_new_party();
