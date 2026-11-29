-- Round 3. Apply through the lead after review.
alter table public.entries drop constraint entries_source_check;
alter table public.entries add constraint entries_source_check check(source in ('manual','voice','scan','bank'));
alter table public.entries alter column created_by set default auth.uid();
create table public.cash_snapshots(
 shop_id uuid primary key references public.shops(id) on delete cascade,
 cash bigint not null check(cash between 0 and 10000000000),
 bank bigint not null check(bank between 0 and 10000000000),
 updated_at timestamptz not null default now()
);
create table public.monthly_figures(
 id uuid primary key default gen_random_uuid(),shop_id uuid not null references public.shops(id) on delete cascade,
 month text not null check(month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 revenue bigint not null check(revenue between 0 and 10000000000),
 cogs bigint not null check(cogs between 0 and 10000000000),
 expenses bigint not null check(expenses between 0 and 10000000000),unique(shop_id,month)
);
create table public.incoming_payments(
 id uuid primary key default gen_random_uuid(),shop_id uuid not null references public.shops(id) on delete cascade,
 amount bigint not null check(amount between 1 and 10000000000),memo text not null default '',
 received_at timestamptz not null default now(),status text not null default 'pending' check(status in ('pending','matched','ignored')),
 matched_customer_id uuid,entry_id uuid references public.entries(id),
 foreign key(matched_customer_id,shop_id) references public.customers(id,shop_id)
);
create table public.shop_members(
 id uuid primary key default gen_random_uuid(),shop_id uuid not null references public.shops(id) on delete cascade,
 user_id uuid not null unique references auth.users(id) on delete cascade,
 role text not null check(role in ('owner','editor','viewer')),label text not null,
 joined_at timestamptz not null default now(),last_seen_at timestamptz
);
create table public.shop_invites(
 code text primary key check(code ~ '^\d{6}$'),shop_id uuid not null references public.shops(id) on delete cascade,
 role text not null check(role in ('editor','viewer')),label text not null,
 expires_at timestamptz not null default (now()+interval '24 hours'),used_at timestamptz
);
insert into public.shop_members(shop_id,user_id,role,label) select id,owner_id,'owner','Máy chủ cửa hàng' from public.shops;
create function public.is_shop_member(sid uuid,min_role text default 'viewer') returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.shop_members where shop_id=sid and user_id=auth.uid()
 and (role='owner' or role='editor' and min_role in ('editor','viewer') or role='viewer' and min_role='viewer'))
$$;
revoke all on function public.is_shop_member(uuid,text) from public,anon;
grant execute on function public.is_shop_member(uuid,text) to authenticated;
-- Replace all prior owner policies, including restrictive legacy policies.
do $$
declare t text;p record;
begin
 foreach t in array array['shops','customers','entries','promises','reminders','share_links','cash_snapshots','monthly_figures','incoming_payments','shop_members','shop_invites'] loop
  for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
   execute format('drop policy %I on public.%I',p.policyname,t);
  end loop;
  execute format('alter table public.%I enable row level security',t);
  if t='shops' then
   execute 'create policy shop_read on public.shops for select to authenticated using(public.is_shop_member(id))';
   execute 'create policy shop_create on public.shops for insert to authenticated with check(owner_id=auth.uid() and not exists(select 1 from public.shop_members where user_id=auth.uid()))';
   execute 'create policy shop_edit on public.shops for update to authenticated using(public.is_shop_member(id,''owner'')) with check(public.is_shop_member(id,''owner''))';
  else
   execute format('create policy member_read on public.%I for select to authenticated using(public.is_shop_member(shop_id))',t);
   execute format('create policy member_write on public.%I for all to authenticated using(public.is_shop_member(shop_id,%L)) with check(public.is_shop_member(shop_id,%L))',t,
    case when t in ('shop_members','shop_invites') then 'owner' else 'editor' end,
    case when t in ('shop_members','shop_invites') then 'owner' else 'editor' end);
  end if;
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
create function public.register_shop_owner() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.shop_members(shop_id,user_id,role,label) values(new.id,new.owner_id,'owner','Máy chủ cửa hàng');
 return new;
end $$;
create trigger register_shop_owner after insert on public.shops for each row execute function public.register_shop_owner();
create function public.join_shop(code text) returns uuid language plpgsql security definer set search_path=public as $$
declare invitation public.shop_invites;own public.shops;uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'unauthorized';end if;
 perform pg_advisory_xact_lock(hashtext(uid::text));
 select * into invitation from public.shop_invites i where i.code=join_shop.code for update;
 if not found or invitation.used_at is not null or invitation.expires_at<=now() then raise exception 'invalid invite' using errcode='23514';end if;
 select * into own from public.shops where owner_id=uid for update;
 if own.id=invitation.shop_id then raise exception 'already a member' using errcode='23514';end if;
 if own.id is not null then
  if exists(select 1 from public.customers where shop_id=own.id)
   or exists(select 1 from public.incoming_payments where shop_id=own.id)
   or exists(select 1 from public.cash_snapshots where shop_id=own.id)
   or exists(select 1 from public.monthly_figures where shop_id=own.id)
   or exists(select 1 from public.shop_members where shop_id=own.id and user_id<>uid)
  then raise exception 'shop has data' using errcode='23514';end if;
  delete from public.shops where id=own.id;
 elsif exists(select 1 from public.shop_members where user_id=uid) then
  raise exception 'already a member' using errcode='23514';
 end if;
 insert into public.shop_members(shop_id,user_id,role,label) values(invitation.shop_id,uid,invitation.role,invitation.label);
 update public.shop_invites set used_at=now() where shop_invites.code=invitation.code;
 return invitation.shop_id;
end $$;
revoke all on function public.join_shop(text) from public,anon;
grant execute on function public.join_shop(text) to authenticated;
