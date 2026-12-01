-- Review and apply through the lead. Pending proposals never change the ledger.
create table public.agent_actions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  proposal jsonb not null check (proposal->>'kind' in ('entry','promise','reminder','party','cash','void')),
  source text not null check (source in ('voice','text')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '15 minutes'),
  used_at timestamptz, cancelled_at timestamptz, result jsonb,
  check ((used_at is null) = (result is null)),
  check (used_at is null or cancelled_at is null)
);
create index agent_actions_expiry on public.agent_actions(expires_at) where used_at is null;
alter table public.agent_actions enable row level security;
create policy agent_action_read on public.agent_actions for select to authenticated
  using(user_id=auth.uid() and public.is_shop_member(shop_id));
create policy agent_action_insert on public.agent_actions for insert to authenticated
  with check(user_id=auth.uid() and public.is_shop_member(shop_id,'editor') and used_at is null and cancelled_at is null);
create policy agent_action_update on public.agent_actions for update to authenticated
  using(user_id=auth.uid() and public.is_shop_member(shop_id,'editor'))
  with check(user_id=auth.uid() and public.is_shop_member(shop_id,'editor'));
revoke all on public.agent_actions from public,anon,authenticated;
grant select,insert(id,shop_id,user_id,proposal,source,expires_at),update(used_at,cancelled_at,result)
  on public.agent_actions to authenticated;

-- Lead review: clients may only cancel an open proposal. Marking it used (and writing
-- the result that undo_agent_new_party trusts) is reserved to confirm_agent_action.
create function public.agent_actions_guard() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
  if old.used_at is not null or old.cancelled_at is not null then
    raise exception 'action closed' using errcode='23514'; end if;
  if (new.used_at is not null or new.result is not null)
     and coalesce(current_setting('modebt.agent_confirm',true),'')<>'on' then
    raise exception 'confirm only' using errcode='42501'; end if;
  return new;
end $$;
create trigger agent_actions_guard before update on public.agent_actions
for each row execute function public.agent_actions_guard();

-- All payload rows use the same encoders as the ordinary REST endpoints. Check tenant
-- and current role again inside the transaction, including direct PostgREST calls.
create function public.confirm_agent_action(aid uuid,sid uuid,cmd jsonb) returns jsonb
language plpgsql security invoker set search_path=public as $$
declare
  a public.agent_actions; c public.customers; e public.entries; p public.promises;
  body jsonb; outp jsonb; k text; pid uuid; eid uuid; token_value text;
begin
  if not public.is_shop_member(sid,'editor') then raise exception 'forbidden' using errcode='42501'; end if;
  select * into a from public.agent_actions where id=aid and shop_id=sid and user_id=auth.uid() for update;
  if not found then raise exception 'missing action' using errcode='P0002'; end if;
  if a.used_at is not null then return a.result; end if;
  if a.cancelled_at is not null or least(a.expires_at,a.created_at+interval '15 minutes')<=clock_timestamp()
    then raise exception 'expired action' using errcode='23514'; end if;
  k:=a.proposal->>'kind';
  if k is distinct from cmd->>'kind' then raise exception 'invalid action' using errcode='23514'; end if;
  outp:=jsonb_build_object('summary',cmd->>'summary');
  if cmd ? 'party' and k in ('party','entry','promise','reminder') then
    body:=cmd->'party';
    insert into public.customers(id,shop_id,name,name_search,phone,role)
      values(coalesce((body->>'id')::uuid,gen_random_uuid()),sid,body->>'name',body->>'name_search',body->>'phone',body->>'role')
      returning * into c;
    outp:=outp||jsonb_build_object('party',to_jsonb(c));
  end if;
  if k in ('entry','promise','reminder') then
    body:=cmd->k;
    pid:=(body->>'customer_id')::uuid;
    select * into c from public.customers where id=pid and shop_id=sid and archived_at is null for share;
    if not found or (k in ('promise','reminder') and c.role<>'customer') then
      raise exception 'invalid party' using errcode='23514'; end if;
  end if;
  if k='entry' then
    insert into public.entries(shop_id,customer_id,kind,due_date,amount,items,note,occurred_at,source,created_by)
      values(sid,pid,body->>'kind',(body->>'due_date')::date,(body->>'amount')::bigint,
        body->'items',body->>'note',(body->>'occurred_at')::timestamptz,a.source,auth.uid()) returning * into e;
    outp:=outp||jsonb_build_object('entry',to_jsonb(e));
  end if;
  if k='promise' or (k='entry' and e.kind='credit' and cmd ? 'promise') then
    body:=cmd->'promise';
    insert into public.promises(id,shop_id,customer_id,amount,due_date)
      values(coalesce(e.id,gen_random_uuid()),sid,pid,(body->>'amount')::bigint,(body->>'due_date')::date) returning * into p;
    outp:=outp||jsonb_build_object('promise',to_jsonb(p));
  elsif k='reminder' then
    insert into public.reminders(shop_id,customer_id,tone,channel,message,balance_at_send)
      values(sid,pid,body->>'tone',body->>'channel',body->>'message',(body->>'balance_at_send')::bigint);
    select token into token_value from public.share_links where shop_id=sid and customer_id=pid and revoked_at is null limit 1;
    if not found then
      insert into public.share_links(shop_id,customer_id,token) values(sid,pid,cmd->>'token')
        on conflict(shop_id,customer_id) where revoked_at is null do nothing returning token into token_value;
      if not found then select token into strict token_value from public.share_links where shop_id=sid and customer_id=pid and revoked_at is null; end if;
    end if;
    outp:=outp||jsonb_build_object('token',token_value,'message',body->>'message','phone',c.phone);
  elsif k='cash' then
    body:=cmd->'cash';
    insert into public.cash_snapshots(shop_id,cash,bank,updated_at)
      values(sid,(body->>'cash')::bigint,(body->>'bank')::bigint,(body->>'updated_at')::timestamptz)
      on conflict(shop_id) do update set cash=excluded.cash,bank=excluded.bank,updated_at=excluded.updated_at;
    outp:=outp||jsonb_build_object('cash',cmd->'drawer');
  elsif k='void' then
    eid:=(cmd->>'entryId')::uuid;
    if not exists(select 1 from public.entries where shop_id=sid and id=eid) then raise exception 'missing entry' using errcode='P0002'; end if;
    outp:=outp||jsonb_build_object('entry',public.void_entry(eid,cmd->>'reason',null)->'voided');
  end if;
  perform set_config('modebt.agent_confirm','on',true);
  update public.agent_actions set result=outp,used_at=now() where id=aid;
  perform set_config('modebt.agent_confirm','',true);
  return outp;
end $$;
revoke all on function public.confirm_agent_action(uuid,uuid,jsonb) from public,anon;
grant execute on function public.confirm_agent_action(uuid,uuid,jsonb) to authenticated;

-- Paired promises deliberately use the same generated UUID as the credit.
-- Ordinary void_entry (including undo from either client) cleans up the linked date.
create function public.undo_agent_credit_promise() returns trigger language plpgsql
security invoker set search_path=public as $$
begin
  delete from public.promises where id=new.id and shop_id=new.shop_id and customer_id=new.customer_id;
  return new;
end $$;
create trigger undo_agent_credit_promise after update of voided_at on public.entries
for each row when(old.voided_at is null and new.voided_at is not null and new.kind='credit')
execute function public.undo_agent_credit_promise();
