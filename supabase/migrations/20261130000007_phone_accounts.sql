-- Canonical phone registry and distributed rate limits for Modebt sessions.
-- UUIDs are reserved before calling GoTrue. Deliberately no FK here: a reserved
-- UUID may not yet exist in auth.users after a provisioning failure. All actual
-- ledger FKs continue to reference the real auth.users UUID, unchanged.
create table public.modebt_phone_accounts (
  phone text primary key check (phone ~ '^\+84[35789][0-9]{8}$'),
  user_id uuid not null unique,
  created_at timestamptz not null default now()
);
alter table public.modebt_phone_accounts enable row level security;
revoke all on public.modebt_phone_accounts from public, anon, authenticated;
grant select, insert on public.modebt_phone_accounts to service_role;

-- Serialize phone AND candidate UUID across processes. A user can only be claimed
-- once. Never change/release an existing reservation on failure: retries resume it.
create function public.modebt_claim_phone(p_phone text, p_candidate_user_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare chosen uuid;
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
  if p_phone is null or p_phone !~ '^\+84[35789][0-9]{8}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('modebt:phone:' || p_phone, 0));
  select user_id into chosen from public.modebt_phone_accounts where phone = p_phone;
  if chosen is not null then return chosen; end if;
  if p_candidate_user_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('modebt:user:' || p_candidate_user_id::text, 0));
    -- Preserve an existing anonymous OR verified legacy email user only on its
    -- first phone claim. Trust no client-controlled phone metadata.
    if exists(select 1 from auth.users where id = p_candidate_user_id)
       and not exists(select 1 from public.modebt_phone_accounts where user_id = p_candidate_user_id) then
      chosen := p_candidate_user_id;
    end if;
  end if;
  if chosen is null then chosen := gen_random_uuid(); end if;
  insert into public.modebt_phone_accounts(phone, user_id) values (p_phone, chosen);
  return chosen;
end $$;
revoke all on function public.modebt_claim_phone(text, uuid) from public, anon, authenticated;
grant execute on function public.modebt_claim_phone(text, uuid) to service_role;

-- Distributed rate limits for public phone login (not per-instance memory).
create table public.modebt_phone_limits (
  key text primary key,
  hits integer not null,
  expires_at timestamptz not null
);
create index on public.modebt_phone_limits(expires_at);
alter table public.modebt_phone_limits enable row level security;
revoke all on public.modebt_phone_limits from public, anon, authenticated;
create function public.modebt_phone_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
  if length(p_key) > 100 or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit' using errcode = '22023';
  end if;
  delete from public.modebt_phone_limits where expires_at <= now();
  insert into public.modebt_phone_limits as limits(key,hits,expires_at)
  values(p_key,1,now()+make_interval(secs => p_window_seconds))
  on conflict(key) do update set hits = least(limits.hits+1,p_limit+1)
  returning hits into n;
  return n <= p_limit;
end $$;
revoke all on function public.modebt_phone_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.modebt_phone_rate_limit(text, integer, integer) to service_role;
