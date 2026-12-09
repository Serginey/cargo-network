-- Step 3+4: places, posts (the board), contact reveal.
-- RLS on everywhere. Browsers never insert posts directly: they call create_post(),
-- which enforces rate limits, the duplicate guard and the note rules.

create table public.places (
  code     text primary key check (code ~ '^[a-z0-9_]+$'),
  country  text not null check (country in ('RW', 'TZ', 'KE', 'UG', 'CD', 'BI')),
  name     text not null,
  kind     text not null check (kind in ('city', 'port', 'border', 'other')),
  sort     int  not null default 100
);
alter table public.places enable row level security;
revoke all on public.places from anon, authenticated;
grant select on public.places to anon, authenticated;
create policy places_read on public.places for select to anon, authenticated using (true);

insert into public.places (code, country, name, kind, sort) values
  ('dar_es_salaam', 'TZ', 'Dar es Salaam', 'port',   10),
  ('mombasa',       'KE', 'Mombasa',       'port',   11),
  ('kigali',        'RW', 'Kigali',        'city',   20),
  ('kampala',       'UG', 'Kampala',       'city',   21),
  ('nairobi',       'KE', 'Nairobi',       'city',   22),
  ('goma',          'CD', 'Goma',          'city',   23),
  ('bukavu',        'CD', 'Bukavu',        'city',   24),
  ('lubumbashi',    'CD', 'Lubumbashi',    'city',   25),
  ('bujumbura',     'BI', 'Bujumbura',     'city',   26),
  ('mwanza',        'TZ', 'Mwanza',        'city',   27),
  ('isaka',         'TZ', 'Isaka',         'city',   28),
  ('rubavu',        'RW', 'Rubavu (Gisenyi)', 'border', 40),
  ('rusumo',        'RW', 'Rusumo',        'border', 41),
  ('kagitumba',     'RW', 'Kagitumba',     'border', 42),
  ('cyanika',       'RW', 'Cyanika',       'border', 43),
  ('nemba',         'RW', 'Nemba',         'border', 44),
  ('kabanga',       'TZ', 'Kabanga',       'border', 45),
  ('malaba',        'UG', 'Malaba',        'border', 46),
  ('busia',         'UG', 'Busia',         'border', 47),
  ('other_rw',      'RW', 'Other',         'other',  900),
  ('other_tz',      'TZ', 'Other',         'other',  901),
  ('other_ke',      'KE', 'Other',         'other',  902),
  ('other_ug',      'UG', 'Other',         'other',  903),
  ('other_cd',      'CD', 'Other',         'other',  904),
  ('other_bi',      'BI', 'Other',         'other',  905);

create table public.posts (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete cascade,
  kind             text not null check (kind in ('truck', 'load')),
  from_place       text not null references public.places (code),
  to_place         text not null references public.places (code),
  shipping_lines   text[] not null
    check (cardinality(shipping_lines) between 1 and 6
           and shipping_lines <@ array['CMA_CGM', 'PIL', 'MAERSK', 'MSC', 'OTHER', 'NONE']),
  sizes            text[] not null
    check (cardinality(sizes) between 1 and 2 and sizes <@ array['20ft', '40ft']),
  container_state  text not null check (container_state in ('empty', 'loaded')),
  trucks_count     int  not null check (trucks_count between 1 and 50),
  available_on     date not null,
  note             text check (note is null or (
                     char_length(note) <= 140
                     and note !~* '(https?://|www\.|\.(com|net|org|rw|tz|ke|ug|cd|co)\b)'
                     and note !~ '[0-9][0-9 ().\-]{7,}[0-9]'
                   )),
  status           text not null default 'active' check (status in ('active', 'found', 'hidden')),
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null default now() + interval '7 days',
  check (from_place <> to_place)
);
create index posts_board on public.posts (kind, created_at desc, id desc) where status = 'active';
create index posts_owner on public.posts (owner_id, created_at desc);
alter table public.posts enable row level security;

revoke all on public.posts from anon, authenticated;
grant select on public.posts to authenticated;
grant update (status) on public.posts to authenticated;

-- Owners see all their own posts; everyone else sees only live ones.
create policy posts_select on public.posts for select to authenticated
  using (owner_id = auth.uid() or (status = 'active' and expires_at > now()));
-- The only direct update allowed: the owner marks their live post as found.
create policy posts_owner_found on public.posts for update to authenticated
  using (owner_id = auth.uid() and status = 'active')
  with check (owner_id = auth.uid() and status = 'found');

-- Board view, safe for anonymous visitors: poster name/company/role, never a number.
create view public.board_posts as
  select p.id, p.kind, p.from_place, p.to_place, p.shipping_lines, p.sizes,
         p.container_state, p.trucks_count, p.available_on, p.note,
         p.created_at, p.expires_at, p.owner_id,
         pp.full_name as owner_name, pp.company as owner_company, pp.role as owner_role
  from public.posts p
  join public.public_profiles pp on pp.id = p.owner_id
  where p.status = 'active' and p.expires_at > now();
grant select on public.board_posts to anon, authenticated;

-- Create a post. Rate limits and rules live here, not in the browser.
create function public.create_post(
  p_kind text, p_from text, p_to text, p_lines text[], p_sizes text[],
  p_state text, p_trucks int, p_date date, p_note text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = uid and status = 'active') then
    raise exception 'profile required' using errcode = '28000';
  end if;
  if p_date < current_date - 1 or p_date > current_date + 60 then
    raise exception 'date out of range' using errcode = '22023';
  end if;
  if (select count(*) from public.posts
       where owner_id = uid and status = 'active' and expires_at > now()) >= 3 then
    raise exception 'too many active posts' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.posts
              where owner_id = uid and kind = p_kind and from_place = p_from and to_place = p_to
                and sizes = p_sizes and created_at > now() - interval '24 hours'
                and status = 'active') then
    raise exception 'duplicate post' using errcode = 'P0002';
  end if;
  if not public.check_rate_limit('user:' || uid, 'post_create', 5, interval '24 hours') then
    raise exception 'rate limited' using errcode = 'P0003';
  end if;

  insert into public.posts (owner_id, kind, from_place, to_place, shipping_lines, sizes,
                            container_state, trucks_count, available_on, note)
  values (uid, p_kind, p_from, p_to, p_lines, p_sizes, p_state, p_trucks, p_date, clean_note)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_post(text, text, text, text[], text[], text, int, date, text) from public, anon;
grant execute on function public.create_post(text, text, text, text[], text[], text, int, date, text) to authenticated;

-- Who tapped Contact on which post. Evidence for the jobs/reviews step later.
create table public.post_contacts (
  post_id    uuid not null references public.posts (id) on delete cascade,
  member_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, member_id)
);
alter table public.post_contacts enable row level security;
revoke all on public.post_contacts from anon, authenticated;
-- (No policies: written only by reveal_contact.)

-- The one way to get someone's WhatsApp number: one post at a time, logged, rate limited.
create function public.reveal_contact(p_post_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  owner uuid;
  number text;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = uid and status = 'active') then
    raise exception 'profile required' using errcode = '28000';
  end if;
  select owner_id into owner from public.posts
   where id = p_post_id and status = 'active' and expires_at > now();
  if owner is null then
    raise exception 'post not available' using errcode = 'P0004';
  end if;
  if owner = uid then
    raise exception 'own post' using errcode = 'P0005';
  end if;
  select whatsapp_e164 into number from public.profile_contacts where user_id = owner;
  if number is null then
    raise exception 'no contact' using errcode = 'P0004';
  end if;
  -- re-opening a post you already contacted is free; new reveals count against the cap
  if not exists (select 1 from public.post_contacts where post_id = p_post_id and member_id = uid) then
    if not public.check_rate_limit('user:' || uid, 'reveal_contact', 30, interval '24 hours') then
      raise exception 'rate limited' using errcode = 'P0003';
    end if;
    insert into public.post_contacts (post_id, member_id) values (p_post_id, uid);
  end if;
  return number;
end;
$$;
revoke all on function public.reveal_contact(uuid) from public, anon;
grant execute on function public.reveal_contact(uuid) to authenticated;
