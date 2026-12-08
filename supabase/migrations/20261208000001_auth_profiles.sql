-- Step 2: profiles, private WhatsApp contacts, rate limiting.
-- Every table has RLS on. Browser roles get only explicit, column-level grants.

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (char_length(btrim(full_name)) between 2 and 80),
  company     text check (company is null or char_length(btrim(company)) between 1 and 80),
  role        text not null check (role in ('truck_owner', 'cargo_owner', 'broker')),
  language    text not null default 'rw' check (language in ('rw', 'sw', 'en')),
  status      text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, full_name, company, role, language) on public.profiles to authenticated;
grant update (full_name, company, role, language) on public.profiles to authenticated;

create policy profiles_select_members on public.profiles
  for select to authenticated using (status = 'active' or id = auth.uid());
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and status = 'active')
  with check (id = auth.uid());

-- Public view for anonymous visitors: name, company, role, member since. Never a number.
create view public.public_profiles as
  select id, full_name, company, role, created_at
  from public.profiles
  where status = 'active';
grant select on public.public_profiles to anon, authenticated;

-- WhatsApp numbers: no direct table access for any browser role.
create table public.profile_contacts (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  whatsapp_e164  text not null
    check (whatsapp_e164 ~ '^\+(250|255|254|256|243)[0-9]{8,9}$'),
  updated_at     timestamptz not null default now()
);
alter table public.profile_contacts enable row level security;
revoke all on public.profile_contacts from anon, authenticated;
-- (No policies: RLS denies everything except the security-definer functions below.)

create function public.set_my_whatsapp(p_number text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  insert into public.profile_contacts (user_id, whatsapp_e164)
  values (auth.uid(), p_number)
  on conflict (user_id) do update
    set whatsapp_e164 = excluded.whatsapp_e164, updated_at = now();
end;
$$;

create function public.get_my_whatsapp()
returns text
language sql security definer set search_path = public stable
as $$
  select whatsapp_e164 from public.profile_contacts where user_id = auth.uid();
$$;

revoke all on function public.set_my_whatsapp(text), public.get_my_whatsapp() from public, anon;
grant execute on function public.set_my_whatsapp(text), public.get_my_whatsapp() to authenticated;

-- Rate limiting backed by Postgres.
create table public.rate_events (
  id          bigint generated always as identity primary key,
  key         text not null,
  action      text not null,
  created_at  timestamptz not null default now()
);
create index rate_events_lookup on public.rate_events (key, action, created_at desc);
alter table public.rate_events enable row level security;
revoke all on public.rate_events from anon, authenticated;

-- Returns true and records the event if under the limit; false (records nothing) if over.
create function public.check_rate_limit(p_key text, p_action text, p_max int, p_window interval)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  used int;
begin
  -- serialise per key+action so two parallel requests can't both slip under the cap
  perform pg_advisory_xact_lock(hashtextextended(p_key || '|' || p_action, 0));
  select count(*) into used from public.rate_events
   where key = p_key and action = p_action and created_at > now() - p_window;
  if used >= p_max then
    return false;
  end if;
  insert into public.rate_events (key, action) values (p_key, p_action);
  return true;
end;
$$;
revoke all on function public.check_rate_limit(text, text, int, interval) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, text, int, interval) to service_role;
