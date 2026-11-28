create extension if not exists pgcrypto;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'Tiệm của tôi',
  bank_bin text check (bank_bin ~ '^\d{6}$'),
  bank_account text,
  bank_account_name text,
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  name_search text not null,
  phone text check (phone ~ '^0\d{9}$'),
  note text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, shop_id)
);
create index on public.customers (shop_id, name_search);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null,
  foreign key (customer_id, shop_id) references public.customers(id, shop_id) on delete cascade,
  kind text not null check (kind in ('credit','payment')),
  amount bigint not null check (amount > 0 and amount <= 10000000000),
  items jsonb not null default '[]',
  note text,
  occurred_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual','voice')),
  created_by uuid references auth.users(id),
  voided_at timestamptz,
  void_reason text,
  replaces_entry_id uuid references public.entries(id),
  created_at timestamptz not null default now()
);
create index on public.entries (shop_id, customer_id, occurred_at);

create table public.promises (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null,
  foreign key (customer_id, shop_id) references public.customers(id, shop_id) on delete cascade,
  amount bigint not null check (amount > 0 and amount <= 10000000000),
  due_date date not null,
  status text not null default 'open' check (status in ('open','kept','missed')),
  created_at timestamptz not null default now()
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null,
  foreign key (customer_id, shop_id) references public.customers(id, shop_id) on delete cascade,
  tone text not null check (tone in ('gentle','clear','firm')),
  channel text not null check (channel in ('zalo','sms','copy')),
  message text not null,
  balance_at_send bigint not null,
  created_at timestamptz not null default now()
);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null,
  foreign key (customer_id, shop_id) references public.customers(id, shop_id) on delete cascade,
  token text not null unique check (length(token) >= 24),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Entries are append-only for clients: only voiding is allowed.
create or replace function public.entries_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if auth.role() = 'service_role'
       and current_setting('so_no.seed_reset', true) = old.shop_id::text
       and exists (select 1 from public.shops where id = old.shop_id and name = 'Tạp hóa Cô Ba') then
      return old;
    end if;
    raise exception 'entries cannot be deleted';
  end if;
  if old.voided_at is not null or new.voided_at is null or nullif(trim(new.void_reason), '') is null
     or (to_jsonb(new) - 'voided_at' - 'void_reason') is distinct from
        (to_jsonb(old) - 'voided_at' - 'void_reason') then
    raise exception 'entries are immutable; void and re-create instead';
  end if;
  return new;
end $$;
create trigger entries_guard before update or delete on public.entries for each row execute function public.entries_guard();

create or replace function public.owns_shop(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops where id = sid and owner_id = auth.uid())
$$;

alter table public.shops enable row level security;
alter table public.customers enable row level security;
alter table public.entries enable row level security;
alter table public.promises enable row level security;
alter table public.reminders enable row level security;
alter table public.share_links enable row level security;

create policy shops_owner on public.shops for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy customers_owner on public.customers for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy entries_owner on public.entries for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy promises_owner on public.promises for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy reminders_owner on public.reminders for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy share_links_owner on public.share_links for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
-- Public statements are served by the server with the service role; anon gets no policy.

-- A revoked token is never reused, including concurrent link creation.
create unique index share_links_active_customer on public.share_links(shop_id, customer_id) where revoked_at is null;
create or replace function public.void_entry(entry_id uuid, reason text, replacement jsonb default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare original public.entries; corrected public.entries;
begin
  select * into original from public.entries where id = entry_id for update;
  if not found then raise exception 'entry not found' using errcode = 'P0002'; end if;
  if original.voided_at is not null then raise exception 'already voided'; end if;
  update public.entries set voided_at = now(), void_reason = reason where id = entry_id returning * into original;
  if replacement is not null then
    insert into public.entries(shop_id, customer_id, kind, amount, items, note, occurred_at, source, created_by, replaces_entry_id)
    values (original.shop_id, original.customer_id, replacement->>'kind', (replacement->>'amount')::bigint,
      coalesce(replacement->'items', '[]'::jsonb), replacement->>'note',
      coalesce((replacement->>'occurredAt')::timestamptz, now()), coalesce(replacement->>'source', 'manual'), auth.uid(), original.id)
    returning * into corrected;
  end if;
  return jsonb_build_object('voided', to_jsonb(original), 'replacement', case when corrected.id is null then null else to_jsonb(corrected) end);
end $$;
revoke all on function public.void_entry(uuid, text, jsonb) from public, anon;
grant execute on function public.void_entry(uuid, text, jsonb) to authenticated;

-- Explicit, service-role-only reset for the documented demo shop.
create or replace function public.reset_seed_shop(sid uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'seed reset forbidden'; end if;
  perform 1 from public.shops where id = sid and name = 'Tạp hóa Cô Ba' for update;
  if not found then raise exception 'not the seed shop'; end if;
  perform set_config('so_no.seed_reset', sid::text, true);
  delete from public.customers where shop_id = sid;
  perform set_config('so_no.seed_reset', '', true);
end $$;
revoke all on function public.reset_seed_shop(uuid) from public, anon, authenticated;
grant execute on function public.reset_seed_shop(uuid) to service_role;

-- Reconcile code-calculated balances using the caller's RLS policies.
create view public.customer_balances with (security_invoker = true) as
select c.id as customer_id, c.shop_id,
       coalesce(sum(case when e.voided_at is not null then 0
                         when e.kind = 'credit' then e.amount else -e.amount end), 0) as balance
from public.customers c
left join public.entries e on e.customer_id = c.id and e.shop_id = c.shop_id
group by c.id, c.shop_id;
grant select on public.customer_balances to authenticated;
