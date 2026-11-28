-- Run manually after migration in an isolated Supabase test project. Always rolls back.
begin;
insert into auth.users(id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.shops(id,owner_id,name) values
 ('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Tiệm A'),
 ('10000000-0000-4000-8000-000000000002','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Tiệm B');
insert into public.customers(id,shop_id,name,name_search) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Lan','lan'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Tuấn','tuan');
insert into public.entries(shop_id,customer_id,kind,amount) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','credit',1000),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','credit',2000);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
do $$
begin
 if (select count(*) from public.customers) <> 1 then raise exception 'cross-tenant read'; end if;
 if (select count(*) from public.entries) <> 1 then raise exception 'cross-tenant entries'; end if;
 begin
   insert into public.customers(shop_id,name,name_search) values ('10000000-0000-4000-8000-000000000002','Sai','sai');
   raise exception 'cross-tenant insert allowed';
 exception when insufficient_privilege then null; end;
 begin
   insert into public.entries(shop_id,customer_id,kind,amount) values ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','credit',1000);
   raise exception 'cross-tenant reference allowed';
 exception when foreign_key_violation then null; end;
 begin
   delete from public.entries;
   raise exception 'delete allowed';
 exception when raise_exception then
   if sqlerrm <> 'entries cannot be deleted' then raise; end if;
 end;
 begin
   update public.entries set note = 'changed';
   raise exception 'mutation allowed';
 exception when raise_exception then
   if sqlerrm <> 'entries are immutable; void and re-create instead' then raise; end if;
 end;
end $$;
reset role;
set local role anon;
do $$ begin
 if (select count(*) from public.share_links) <> 0 then raise exception 'anon links leaked'; end if;
 if (select count(*) from public.entries) <> 0 then raise exception 'anon entries leaked'; end if;
end $$;
rollback;
