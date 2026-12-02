-- Round 11: ô "Nguồn vốn" — danh sách nguồn vốn của cửa hàng (vốn tự có, vay ngân hàng, người thân...).
-- Đọc: mọi thành viên (viewer+). Ghi: owner/editor. Ghi cả danh sách qua replace_capital_sources (một giao dịch).
create table public.capital_sources(
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.shops(id) on delete cascade,
 position smallint not null default 0 check(position between 0 and 19),
 kind text not null check(kind in ('owner','bank_loan','credit_line','family','supplier_credit','other')),
 label text not null check(char_length(btrim(label)) between 1 and 60),
 amount bigint not null check(amount between 0 and 10000000000),
 monthly_rate numeric(5,2) check(monthly_rate between 0 and 10),
 due_date date,
 note text check(note is null or char_length(note) <= 200),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index capital_sources_shop_idx on public.capital_sources(shop_id, position);

alter table public.capital_sources enable row level security;
create policy member_read on public.capital_sources for select to authenticated
 using(public.is_shop_member(shop_id,'viewer'));
create policy member_write on public.capital_sources for all to authenticated
 using(public.is_shop_member(shop_id,'editor'))
 with check(public.is_shop_member(shop_id,'editor'));
grant select,insert,update,delete on public.capital_sources to authenticated;

-- Thay cả danh sách (tối đa 20 dòng). Dòng giữ id cũ chỉ đổi updated_at khi nội dung đổi.
create function public.replace_capital_sources(sid uuid, lines jsonb) returns void
language plpgsql security invoker set search_path=public as $$
declare line jsonb; i int := 0; keep uuid[] := '{}'; lid uuid;
begin
 if not public.is_shop_member(sid,'editor') then raise exception 'forbidden' using errcode='42501'; end if;
 if jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) > 20 then
  raise exception 'too many capital sources' using errcode='23514';
 end if;
 perform 1 from public.shops where id=sid for update;
 for line in select value from jsonb_array_elements(lines) loop
  lid := nullif(line->>'id','')::uuid;
  if lid is not null and exists(select 1 from public.capital_sources where id=lid and shop_id=sid) then
   update public.capital_sources set
    position=i, kind=line->>'kind', label=btrim(line->>'label'), amount=(line->>'amount')::bigint,
    monthly_rate=(line->>'monthly_rate')::numeric, due_date=(line->>'due_date')::date, note=nullif(line->>'note',''),
    updated_at=case when (kind,label,amount,monthly_rate,due_date,note) is distinct from
     (line->>'kind',btrim(line->>'label'),(line->>'amount')::bigint,(line->>'monthly_rate')::numeric,(line->>'due_date')::date,nullif(line->>'note',''))
     then now() else updated_at end,
    updated_by=case when (kind,label,amount,monthly_rate,due_date,note) is distinct from
     (line->>'kind',btrim(line->>'label'),(line->>'amount')::bigint,(line->>'monthly_rate')::numeric,(line->>'due_date')::date,nullif(line->>'note',''))
     then auth.uid() else updated_by end
   where id=lid and shop_id=sid;
  else
   insert into public.capital_sources(shop_id,position,kind,label,amount,monthly_rate,due_date,note)
   values(sid,i,line->>'kind',btrim(line->>'label'),(line->>'amount')::bigint,(line->>'monthly_rate')::numeric,
    (line->>'due_date')::date,nullif(line->>'note',''))
   returning id into lid;
  end if;
  keep := keep || lid;
  i := i + 1;
 end loop;
 delete from public.capital_sources where shop_id=sid and not (id = any(keep));
end $$;
revoke all on function public.replace_capital_sources(uuid,jsonb) from public,anon;
grant execute on function public.replace_capital_sources(uuid,jsonb) to authenticated;
