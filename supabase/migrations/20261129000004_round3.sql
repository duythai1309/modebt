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
   execute format('create policy member_read on public.%I for select to authenticated using(public.is_shop_member(shop_id,%L))',t,case when t='shop_invites' then 'owner' else 'viewer' end);
   execute format('create policy member_write on public.%I for all to authenticated using(public.is_shop_member(shop_id,%L)) with check(public.is_shop_member(shop_id,%L))',t,
    case when t in ('shop_members','shop_invites') then 'owner' else 'editor' end,
    case when t in ('shop_members','shop_invites') then 'owner' else 'editor' end);
  end if;
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
-- Members are only added by register_shop_owner / join_shop (security definer).
-- The owner may relabel or change the role of other members, or remove them, but never the owner row.
drop policy member_write on public.shop_members;
create policy member_update on public.shop_members for update to authenticated
 using(public.is_shop_member(shop_id,'owner') and role<>'owner')
 with check(public.is_shop_member(shop_id,'owner') and role in ('editor','viewer'));
create policy member_delete on public.shop_members for delete to authenticated
 using(public.is_shop_member(shop_id,'owner') and role<>'owner');
revoke insert on public.shop_members from authenticated;
revoke update on public.shop_members from authenticated;
grant update(role,label,last_seen_at) on public.shop_members to authenticated;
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

create function public.import_lines(sid uuid,lines jsonb) returns jsonb language plpgsql security invoker set search_path=public as $$
declare line jsonb;pid uuid;eid uuid;ids jsonb:='[]';parties int:=0;
begin
 if not public.is_shop_member(sid,'editor') then raise exception 'forbidden' using errcode='42501';end if;
 perform 1 from public.shops where id=sid for update;
 for line in select value from jsonb_array_elements(lines) loop
  pid:=(line->>'partyId')::uuid;
  if pid is null then
   select id into pid from public.customers where shop_id=sid and role=line->>'role' and lower(name)=lower(line->>'partyName') and archived_at is null limit 1;
   if pid is null then
    insert into public.customers(shop_id,name,name_search,role) values(sid,line->>'partyName',coalesce(line->>'nameSearch',lower(line->>'partyName')),line->>'role') returning id into pid;
    parties:=parties+1;
   end if;
  end if;
  if not exists(select 1 from public.customers where id=pid and shop_id=sid and role=line->>'role') then raise exception 'invalid party' using errcode='23514';end if;
  insert into public.entries(shop_id,customer_id,kind,amount,items,note,occurred_at,source,due_date)
  values(sid,pid,line->>'kind',(line->>'amount')::bigint,coalesce(line->'items','[]'),line->>'note',coalesce((line->>'occurredAt')::timestamptz,now()),'scan',(line->>'dueDate')::date) returning id into eid;
  ids:=ids||jsonb_build_array(eid);
 end loop;
 return jsonb_build_object('createdParties',parties,'createdEntries',jsonb_array_length(ids),'entryIds',ids);
end $$;
create function public.confirm_incoming(sid uuid,pid uuid,cid uuid) returns jsonb language plpgsql security invoker set search_path=public as $$
declare payment public.incoming_payments;entry public.entries;
begin
 if not public.is_shop_member(sid,'editor') then raise exception 'forbidden' using errcode='42501';end if;
 select * into payment from public.incoming_payments where id=pid and shop_id=sid for update;
 if not found then raise exception 'not found' using errcode='P0002';end if;
 if payment.status<>'pending' then raise exception 'already confirmed' using errcode='23514';end if;
 if cid is not null then
  if not exists(select 1 from public.customers where id=cid and shop_id=sid and role='customer') then raise exception 'invalid customer' using errcode='23514';end if;
  insert into public.entries(shop_id,customer_id,kind,amount,source,note) values(sid,cid,'payment',payment.amount,'bank',payment.memo) returning * into entry;
 end if;
 update public.incoming_payments set status=case when cid is null then 'ignored' else 'matched' end,matched_customer_id=cid,entry_id=entry.id where id=pid returning * into payment;
 return jsonb_build_object('incoming',to_jsonb(payment),'entry',case when entry.id is null then null else to_jsonb(entry) end);
end $$;
revoke all on function public.import_lines(uuid,jsonb),public.confirm_incoming(uuid,uuid,uuid) from public,anon;
grant execute on function public.import_lines(uuid,jsonb),public.confirm_incoming(uuid,uuid,uuid) to authenticated;
create function public.seed_round3_finances(sid uuid) returns void language plpgsql security invoker set search_path=public as $$
begin
 insert into public.cash_snapshots(shop_id,cash,bank) values(sid,1800000,2400000)
 on conflict(shop_id) do update set cash=excluded.cash,bank=excluded.bank,updated_at=now();
 insert into public.monthly_figures(shop_id,month,revenue,cogs,expenses)
 values(sid,to_char(now() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM'),62400000,53000000,3100000)
 on conflict(shop_id,month) do update set revenue=excluded.revenue,cogs=excluded.cogs,expenses=excluded.expenses;
end $$;
revoke all on function public.seed_round3_finances(uuid) from public,anon;
grant execute on function public.seed_round3_finances(uuid) to authenticated,service_role;
create or replace function public.reset_seed_shop(sid uuid) returns void
language plpgsql security invoker set search_path=public as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'seed reset forbidden';end if;
 perform 1 from public.shops where id=sid and name in ('Tạp hóa Cô Ba','Tạp hóa Phú Lộc') for update;
 if not found then raise exception 'not the seed shop';end if;
 perform set_config('so_no.seed_reset',sid::text,true);
 delete from public.incoming_payments where shop_id=sid;
 delete from public.customers where shop_id=sid;
 perform set_config('so_no.seed_reset','',true);
 perform public.seed_round3_finances(sid);
end $$;
