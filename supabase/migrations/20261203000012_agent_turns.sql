-- WRITE ONLY: lead/user must review and apply. No history can cross a shop or user boundary.
create table public.agent_turns (
  id text not null check (id ~ '^[A-Za-z0-9:_-]{1,120}$'),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  turn jsonb not null check (coalesce(turn->>'role' in ('user','assistant'),false))
    check (coalesce(turn->>'id' = id,false))
    check (octet_length(turn::text) <= 256000)
    check (not jsonb_path_exists(turn, '$.response.actions[*] ? (@.draft == true)'))
    check (not jsonb_path_exists(turn, '$.response.cards[*].doc.pending[*]'))
    check (not jsonb_path_exists(turn, '$.response.cards[*].plan.items[*] ? (@.draft == true)')),
  created_at timestamptz not null default clock_timestamp(),
  primary key (shop_id,user_id,id)
);
create index agent_turns_recent on public.agent_turns(shop_id,user_id,created_at desc,id desc);
alter table public.agent_turns enable row level security;
create policy agent_turns_read on public.agent_turns for select to authenticated
  using (user_id=auth.uid() and public.is_shop_member(shop_id));
create policy agent_turns_append on public.agent_turns for insert to authenticated
  with check (user_id=auth.uid() and public.is_shop_member(shop_id));
grant select on public.agent_turns to authenticated;
grant insert(id,shop_id,user_id,turn) on public.agent_turns to authenticated;
-- Immutable append-only records. Conflict retries use INSERT ... ON CONFLICT DO NOTHING.
