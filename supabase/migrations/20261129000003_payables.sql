alter table public.customers add column role text not null default 'customer'
  check (role in ('customer','supplier'));
alter table public.entries drop constraint entries_kind_check;
alter table public.entries add constraint entries_kind_check check (kind in ('credit','payment','purchase','payout'));
alter table public.entries add column due_date date;
alter table public.entries add constraint entries_due_date_check check (due_date is null or kind = 'purchase');
create or replace function public.void_entry(entry_id uuid, reason text, replacement jsonb default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare original public.entries; corrected public.entries;
begin
  select * into original from public.entries where id = entry_id for update;
  if not found then raise exception 'entry not found' using errcode = 'P0002'; end if;
  if original.voided_at is not null then raise exception 'already voided'; end if;
  update public.entries set voided_at = now(), void_reason = reason where id = entry_id returning * into original;
  if replacement is not null then
    insert into public.entries(shop_id, customer_id, kind, amount, items, note, occurred_at, source, created_by, replaces_entry_id, due_date)
    values (original.shop_id, original.customer_id, replacement->>'kind', (replacement->>'amount')::bigint,
      coalesce(replacement->'items', '[]'::jsonb), replacement->>'note',
      coalesce((replacement->>'occurredAt')::timestamptz, now()), coalesce(replacement->>'source', 'manual'), auth.uid(), original.id, (replacement->>'dueDate')::date)
    returning * into corrected;
  end if;
  return jsonb_build_object('voided', to_jsonb(original), 'replacement', case when corrected.id is null then null else to_jsonb(corrected) end);
end $$;
revoke all on function public.void_entry(uuid, text, jsonb) from public, anon;
grant execute on function public.void_entry(uuid, text, jsonb) to authenticated;

create or replace function public.reset_seed_shop(sid uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'seed reset forbidden'; end if;
  perform 1 from public.shops where id = sid and name in ('Tạp hóa Cô Ba', 'Tạp hóa Phú Lộc') for update;
  if not found then raise exception 'not the seed shop'; end if;
  perform set_config('so_no.seed_reset', sid::text, true);
  delete from public.customers where shop_id = sid;
  perform set_config('so_no.seed_reset', '', true);
end $$;
revoke all on function public.reset_seed_shop(uuid) from public, anon, authenticated;
grant execute on function public.reset_seed_shop(uuid) to service_role;

create or replace view public.customer_balances with (security_invoker = true) as
select c.id as customer_id, c.shop_id,
       coalesce(sum(case when e.voided_at is not null then 0
                         when e.kind in ('credit','purchase') then e.amount else -e.amount end), 0) as balance
from public.customers c
left join public.entries e on e.customer_id = c.id and e.shop_id = c.shop_id
group by c.id, c.shop_id;
grant select on public.customer_balances to authenticated;

-- Keep direct PostgREST writes and atomic corrections consistent with the API.
create or replace function public.party_role_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role then
    raise exception 'party role is immutable' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger party_role_guard before update of role on public.customers
for each row execute function public.party_role_guard();

create or replace function public.entry_role_guard() returns trigger
language plpgsql set search_path = public as $$
declare party_role text;
begin
  select role into party_role from public.customers
    where id = new.customer_id and shop_id = new.shop_id for share;
  if not found or
     (party_role = 'customer' and new.kind not in ('credit','payment')) or
     (party_role = 'supplier' and new.kind not in ('purchase','payout')) then
    raise exception 'entry kind does not match party role' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger entry_role_guard before insert on public.entries
for each row execute function public.entry_role_guard();
