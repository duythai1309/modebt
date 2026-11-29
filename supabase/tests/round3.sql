-- Run only in a disposable local Supabase database after migrations.
begin;
insert into auth.users(id) values
('30000000-0000-4000-8000-000000000001'),
('30000000-0000-4000-8000-000000000002');
insert into public.shops(id,owner_id,name) values
('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','Tiệm kiểm thử A');
insert into public.shop_invites(code,shop_id,role,label,expires_at) values
('012345','40000000-0000-4000-8000-000000000001','viewer','Máy kiểm thử',now()-interval '1 second');
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000002',true);
do $$
begin
 if exists(select 1 from public.shops where id='40000000-0000-4000-8000-000000000001') then raise exception 'B can read A';end if;
 begin
  perform public.join_shop('012345');
  raise exception 'expired invite accepted';
 exception when check_violation then null;
 end;
end $$;
reset role;
update public.shop_invites set expires_at=now()+interval '1 hour' where code='012345';
set local role authenticated;
select public.join_shop('012345');
do $$
begin
 if not exists(select 1 from public.shops where id='40000000-0000-4000-8000-000000000001') then raise exception 'viewer cannot read joined shop';end if;
 begin
  insert into public.cash_snapshots(shop_id,cash,bank) values('40000000-0000-4000-8000-000000000001',1,1);
  raise exception 'viewer can write';
 exception when insufficient_privilege then null;
 end;
end $$;

-- lead additions: owner cannot insert members or touch the owner row
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000001',true);
do $$
begin
 begin
  insert into public.shop_members(shop_id,user_id,role,label) values('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','editor','x');
  raise exception 'owner inserted member';
 exception when insufficient_privilege then null;
 end;
 update public.shop_members set role='viewer' where role='owner';
 if not exists(select 1 from public.shop_members where user_id='30000000-0000-4000-8000-000000000001' and role='owner') then raise exception 'owner row changed';end if;
end $$;
select 'ALL ROUND3 RLS CHECKS PASSED' as result;
rollback;
